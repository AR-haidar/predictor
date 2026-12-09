import { z } from 'zod';
import type {
  AggregationMode,
  ForecastEngineSource,
  ForecastMethodUsed,
  ForecastPoint,
  ForecastSelectionMode,
  HorizonDays,
  SalesPoint,
} from '../shared/types.ts';
import { Z_CI_80, Z_CI_95 } from '../shared/types.ts';

export function todayIso(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysIso(targetIso: string, baseIso: string): number {
  const [y1, m1, d1] = targetIso.split('-').map(Number);
  const [y2, m2, d2] = baseIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t1 - t2) / 86_400_000);
}

const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatShortDateId(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  if (!m || !d) return iso;
  return `${String(d).padStart(2, '0')} ${SHORT_MONTHS_ID[m - 1] ?? ''}`;
}

function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function computeMetrics(actual: number[], fitted: number[]): {
  rmse: number;
  mape: number;
  residualStd: number;
  sse: number;
} {
  const n = actual.length;
  if (n === 0) {
    return { rmse: 0, mape: 0, residualStd: 0, sse: 0 };
  }

  let sse = 0;
  let apeSum = 0;
  let apeCount = 0;
  const residuals: number[] = [];

  for (let i = 0; i < n; i++) {
    const err = actual[i] - fitted[i];
    residuals.push(err);
    sse += err * err;
    if (actual[i] > 0) {
      apeSum += Math.abs(err / actual[i]);
      apeCount++;
    }
  }

  const mse = sse / n;
  const rmse = Math.sqrt(mse);
  const mape = apeCount > 0 ? (apeSum / apeCount) * 100 : 0;

  const meanRes = residuals.reduce((a, b) => a + b, 0) / n;
  const variance =
    n > 1
      ? residuals.reduce((acc, r) => acc + (r - meanRes) ** 2, 0) / (n - 1)
      : mse;
  const residualStd = Math.sqrt(Math.max(variance, 0));

  return {
    rmse: round2(rmse),
    mape: round2(Math.min(mape, 999.99)),
    residualStd: round2(residualStd),
    sse,
  };
}

/**
 * Solve (X^T X + lambda * I) beta = X^T y via Gaussian elimination with partial pivoting.
 */
function solveRidgeOLS(X: number[][], y: number[], lambda = 1e-3): number[] | null {
  const n = X.length;
  if (n === 0) return null;
  const k = X[0].length;
  if (k === 0) return [];

  const A: number[][] = Array.from({ length: k }, () => new Array(k).fill(0));
  const b: number[] = new Array(k).fill(0);

  for (let i = 0; i < n; i++) {
    const row = X[i];
    for (let r = 0; r < k; r++) {
      b[r] += row[r] * y[i];
      for (let c = 0; c < k; c++) {
        A[r][c] += row[r] * row[c];
      }
    }
  }

  for (let i = 0; i < k; i++) {
    // Do not heavily penalize intercept at index 0
    A[i][i] += i === 0 ? 1e-6 : lambda;
  }

  // Augment and pivot
  const M = A.map((row, idx) => [...row, b[idx]]);
  for (let col = 0; col < k; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < k; r++) {
      if (Math.abs(M[r][col]) > maxVal) {
        maxVal = Math.abs(M[r][col]);
        pivotRow = r;
      }
    }
    if (maxVal < 1e-10) return null;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    for (let c = col; c <= k; c++) M[col][c] /= pivot;

    for (let r = 0; r < k; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= k; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  const beta = M.map((row) => row[k]);
  if (beta.some((v) => !Number.isFinite(v))) return null;
  return beta;
}

interface InternalModelFit {
  method: ForecastMethodUsed;
  detail: string;
  fitted: number[];
  forecasts: number[];
  stepStds: number[];
  mape: number;
  rmse: number;
  residualStd: number;
  aic: number;
  usedFallback?: boolean;
}

/**
 * Compute additive weekly seasonal profile (period = 7) when >= 14 points exist.
 */
function extractWeeklySeasonality(series: number[]): {
  seasonal: number[];
  deseasonalized: number[];
} {
  const n = series.length;
  const period = 7;
  const buckets: number[][] = Array.from({ length: period }, () => []);
  const overallMean = series.reduce((a, b) => a + b, 0) / Math.max(n, 1);

  for (let i = 0; i < n; i++) {
    buckets[i % period].push(series[i] - overallMean);
  }

  const rawSeasonal = buckets.map((vals) =>
    vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0
  );
  const seasonalMean = rawSeasonal.reduce((a, b) => a + b, 0) / period;
  const seasonal = rawSeasonal.map((s) => s - seasonalMean);
  const deseasonalized = series.map((v, i) => v - seasonal[i % period]);

  return { seasonal, deseasonalized };
}

/**
 * Auto-ARIMA style grid search over (p, d, q) with optional weekly seasonal component (s=7).
 * Selects the candidate with minimum Akaike Information Criterion (AIC).
 */
function fitAutoArima(series: number[], horizon: number): InternalModelFit {
  const n = series.length;
  const meanY = series.reduce((a, b) => a + b, 0) / Math.max(n, 1);

  const seasonalOptions = n >= 21 ? [false, true] : [false];
  const candidates: Array<{ p: number; d: 0 | 1; q: 0 | 1; seasonal: boolean }> = [];

  for (const seasonal of seasonalOptions) {
    for (const d of [0, 1] as const) {
      for (const p of [0, 1, 2, 3]) {
        for (const q of [0, 1] as const) {
          if (p === 0 && d === 0 && q === 0 && !seasonal) continue;
          if (n - d - p < 8) continue;
          candidates.push({ p, d, q, seasonal });
        }
      }
    }
  }

  let best: InternalModelFit | null = null;

  for (const cand of candidates) {
    const { seasonal: sProfile, deseasonalized } = cand.seasonal
      ? extractWeeklySeasonality(series)
      : { seasonal: new Array(7).fill(0), deseasonalized: [...series] };

    // Apply differencing if d = 1
    const base =
      cand.d === 1
        ? deseasonalized.slice(1).map((v, i) => v - deseasonalized[i])
        : [...deseasonalized];

    const m = base.length;
    const p = cand.p;
    if (m <= p + 4) continue;

    // Step 1: Fit AR(p) with intercept using Ridge OLS
    const X: number[][] = [];
    const y: number[] = [];
    for (let t = p; t < m; t++) {
      const row = [1];
      for (let lag = 1; lag <= p; lag++) {
        row.push(base[t - lag]);
      }
      X.push(row);
      y.push(base[t]);
    }

    const beta = solveRidgeOLS(X, y, 0.05);
    if (!beta) continue;

    // Stability check: avoid explosive AR forecasts
    const arCoeffs = beta.slice(1);
    const arSumAbs = arCoeffs.reduce((a, c) => a + Math.abs(c), 0);
    if (arSumAbs > 1.35) continue;

    // In-sample residuals of AR part
    const arPred: number[] = new Array(m).fill(0);
    const arRes: number[] = new Array(m).fill(0);
    for (let t = 0; t < m; t++) {
      if (t < p) {
        arPred[t] = base[t];
        arRes[t] = 0;
      } else {
        let pred = beta[0];
        for (let lag = 1; lag <= p; lag++) {
          pred += arCoeffs[lag - 1] * base[t - lag];
        }
        arPred[t] = pred;
        arRes[t] = base[t] - pred;
      }
    }

    // Step 2: Optional MA(1) coefficient via grid search minimizing SSE
    let theta = 0;
    let bestMaRes = arRes;
    let bestMaPred = arPred;

    if (cand.q === 1) {
      let minSse = Infinity;
      for (const th of [-0.6, -0.4, -0.2, 0.2, 0.4, 0.6]) {
        const predArr = new Array(m).fill(0);
        const resArr = new Array(m).fill(0);
        let sse = 0;
        for (let t = 0; t < m; t++) {
          if (t < p) {
            predArr[t] = base[t];
            resArr[t] = 0;
          } else {
            let pred = beta[0] + th * resArr[t - 1];
            for (let lag = 1; lag <= p; lag++) {
              pred += arCoeffs[lag - 1] * base[t - lag];
            }
            predArr[t] = pred;
            resArr[t] = base[t] - pred;
            sse += resArr[t] * resArr[t];
          }
        }
        if (sse < minSse) {
          minSse = sse;
          theta = th;
          bestMaRes = resArr;
          bestMaPred = predArr;
        }
      }
    }

    // Reconstruct fitted values on original scale
    const fitted: number[] = new Array(n).fill(meanY);
    if (cand.d === 0) {
      for (let t = 0; t < n; t++) {
        fitted[t] = Math.max(0, bestMaPred[t] + sProfile[t % 7]);
      }
    } else {
      fitted[0] = series[0];
      for (let t = 1; t < n; t++) {
        fitted[t] = Math.max(
          0,
          deseasonalized[t - 1] + bestMaPred[t - 1] + sProfile[t % 7]
        );
      }
    }

    // Evaluate metrics ignoring warmup period
    const warmup = Math.min(Math.max(p + cand.d, 2), Math.floor(n / 3));
    const evalActual = series.slice(warmup);
    const evalFitted = fitted.slice(warmup);
    const metrics = computeMetrics(evalActual, evalFitted);

    const kParams = 1 + p + cand.q + (cand.seasonal ? 6 : 0) + 1;
    const evalN = evalActual.length;
    const sigma2 = Math.max(metrics.sse / Math.max(evalN, 1), 1e-6);
    const aic = evalN * Math.log(sigma2) + 2 * kParams;

    // Multi-step forecasts
    const extBase = [...base];
    let lastErr = bestMaRes[m - 1] ?? 0;
    const deseasonForecast: number[] = [];
    let prevLevel = deseasonalized[n - 1];

    // Damp constant drift when d = 1 so 30-day forecasts stay realistic for UMKM
    const driftDamp = 0.85;

    for (let h = 1; h <= horizon; h++) {
      let stepBase =
        cand.d === 1 ? beta[0] * driftDamp ** h : beta[0];
      for (let lag = 1; lag <= p; lag++) {
        const idx = extBase.length - lag;
        const val = idx >= 0 ? extBase[idx] : 0;
        stepBase += arCoeffs[lag - 1] * val;
      }
      if (cand.q === 1 && h === 1) {
        stepBase += theta * lastErr;
      }
      extBase.push(stepBase);

      if (cand.d === 1) {
        prevLevel = prevLevel + stepBase;
        deseasonForecast.push(prevLevel);
      } else {
        deseasonForecast.push(stepBase);
      }
      lastErr = 0;
    }

    const maxHist = Math.max(...series, 1);
    const forecasts = deseasonForecast.map((val, idx) => {
      const sVal = sProfile[(n + idx) % 7];
      // Prevent runaway numerical explosion beyond realistic upper cap
      const clamped = Math.min(Math.max(0, val + sVal), maxHist * 3.5);
      return round2(clamped);
    });

    // MA(infinity) psi weights for realistic prediction interval growth
    const psi: number[] = [1];
    for (let h = 1; h < horizon; h++) {
      let val = h === 1 && cand.q === 1 ? theta : 0;
      for (let lag = 1; lag <= Math.min(p, h); lag++) {
        val += arCoeffs[lag - 1] * psi[h - lag];
      }
      if (cand.d === 1) {
        val += psi[h - 1] * 0.25;
      }
      psi.push(Math.max(-1.2, Math.min(1.2, val)));
    }

    const stepStds: number[] = [];
    let cumSq = 0;
    for (let h = 0; h < horizon; h++) {
      cumSq += psi[h] * psi[h];
      // Cap variance growth subtly for clean practical UMKM intervals
      const factor = Math.sqrt(Math.min(cumSq, 1 + h * 0.28));
      stepStds.push(metrics.residualStd * factor);
    }

    const detail = cand.seasonal
      ? `SARIMA(${p},${cand.d},${qStr(cand.q)})(0,0,0)[7] + Musiman Mingguan`
      : `ARIMA(${p},${cand.d},${qStr(cand.q)})`;

    if (!best || aic < best.aic) {
      best = {
        method: 'ARIMA',
        detail,
        fitted,
        forecasts,
        stepStds,
        mape: metrics.mape,
        rmse: metrics.rmse,
        residualStd: metrics.residualStd,
        aic,
      };
    }
  }

  return best ?? fitFallbackSes(series, horizon, 'ARIMA');
}

function qStr(q: number): string {
  return String(q);
}

/**
 * ETS (Exponential Smoothing): evaluates SES (A,N,N), Damped Holt (A,Ad,N),
 * and Additive Holt-Winters Weekly Seasonality (A,N,A) & (A,Ad,A).
 */
function fitEts(series: number[], horizon: number): InternalModelFit {
  const n = series.length;
  const period = 7;
  const alphas = [0.1, 0.2, 0.35, 0.5, 0.7];
  const betas = [0.02, 0.08, 0.18];
  const gammas = [0.05, 0.15, 0.3];
  const phi = 0.88; // damped trend factor for realistic retail forecast

  let best: InternalModelFit | null = null;
  const warmup = Math.min(3, Math.floor(n / 4));

  // 1) ETS(A,N,N) — Simple Exponential Smoothing
  for (const alpha of alphas) {
    let level = series[0];
    const fitted: number[] = [level];
    for (let t = 1; t < n; t++) {
      fitted.push(Math.max(0, level));
      level = alpha * series[t] + (1 - alpha) * level;
    }
    const metrics = computeMetrics(series.slice(warmup), fitted.slice(warmup));
    const evalN = n - warmup;
    const aic = evalN * Math.log(Math.max(metrics.sse / evalN, 1e-6)) + 2 * 2;
    const forecasts = Array.from({ length: horizon }, () => round2(Math.max(0, level)));
    const stepStds = Array.from({ length: horizon }, (_, h) =>
      metrics.residualStd * Math.sqrt(1 + h * alpha * alpha)
    );

    if (!best || aic < best.aic) {
      best = {
        method: 'ETS',
        detail: `ETS(A,N,N) · α=${alpha}`,
        fitted,
        forecasts,
        stepStds,
        mape: metrics.mape,
        rmse: metrics.rmse,
        residualStd: metrics.residualStd,
        aic,
      };
    }
  }

  // 2) ETS(A,Ad,N) — Holt Damped Linear Trend
  for (const alpha of alphas) {
    for (const beta of betas) {
      let level = series[0];
      let trend = n >= 4 ? (series[3] - series[0]) / 3 : 0;
      const fitted: number[] = [level];

      for (let t = 1; t < n; t++) {
        const pred = level + phi * trend;
        fitted.push(Math.max(0, pred));
        const prevLevel = level;
        level = alpha * series[t] + (1 - alpha) * pred;
        trend = beta * (level - prevLevel) + (1 - beta) * phi * trend;
      }

      const metrics = computeMetrics(series.slice(warmup), fitted.slice(warmup));
      const evalN = n - warmup;
      const aic = evalN * Math.log(Math.max(metrics.sse / evalN, 1e-6)) + 2 * 4;

      const forecasts: number[] = [];
      let phiSum = 0;
      for (let h = 1; h <= horizon; h++) {
        phiSum += phi ** h;
        forecasts.push(round2(Math.max(0, level + phiSum * trend)));
      }
      const stepStds = Array.from({ length: horizon }, (_, h) =>
        metrics.residualStd * Math.sqrt(1 + h * Math.min(0.32, alpha * alpha + beta * 0.5))
      );

      if (!best || aic < best.aic) {
        best = {
          method: 'ETS',
          detail: `ETS(A,Ad,N) · α=${alpha}, β=${beta}`,
          fitted,
          forecasts,
          stepStds,
          mape: metrics.mape,
          rmse: metrics.rmse,
          residualStd: metrics.residualStd,
          aic,
        };
      }
    }
  }

  // 3) ETS(A,N,A) & ETS(A,Ad,A) — Holt-Winters Additive Weekly Seasonality
  if (n >= period * 2) {
    const firstWeekMean =
      series.slice(0, period).reduce((a, b) => a + b, 0) / period;
    const secondWeekMean =
      series.slice(period, period * 2).reduce((a, b) => a + b, 0) / period;
    const initTrend = (secondWeekMean - firstWeekMean) / period;
    const initSeasonals = Array.from({ length: period }, (_, i) => {
      const s1 = series[i] - firstWeekMean;
      const s2 = series[i + period] - secondWeekMean;
      return (s1 + s2) / 2;
    });
    const initSeasonalAvg = initSeasonals.reduce((a, b) => a + b, 0) / period;
    const centeredInitSeasonals = initSeasonals.map((v) => v - initSeasonalAvg);

    for (const alpha of [0.15, 0.3, 0.45]) {
      for (const gamma of gammas) {
        // Without trend: ETS(A,N,A)
        {
          let level = firstWeekMean;
          const seasonals = [...centeredInitSeasonals];
          const fitted: number[] = [];

          for (let t = 0; t < n; t++) {
            const sIdx = t % period;
            const pred = level + seasonals[sIdx];
            fitted.push(Math.max(0, pred));
            const prevLevel = level;
            level = alpha * (series[t] - seasonals[sIdx]) + (1 - alpha) * prevLevel;
            seasonals[sIdx] =
              gamma * (series[t] - level) + (1 - gamma) * seasonals[sIdx];
          }

          const metrics = computeMetrics(series.slice(warmup), fitted.slice(warmup));
          const evalN = n - warmup;
          const aic = evalN * Math.log(Math.max(metrics.sse / evalN, 1e-6)) + 2 * 9;
          const forecasts = Array.from({ length: horizon }, (_, h) => {
            const sIdx = (n + h) % period;
            return round2(Math.max(0, level + seasonals[sIdx]));
          });
          const stepStds = Array.from({ length: horizon }, (_, h) =>
            metrics.residualStd * Math.sqrt(1 + h * (alpha * alpha + gamma * 0.15))
          );

          if (!best || aic < best.aic) {
            best = {
              method: 'ETS',
              detail: `Holt-Winters ETS(A,N,A) · α=${alpha}, γ=${gamma}`,
              fitted,
              forecasts,
              stepStds,
              mape: metrics.mape,
              rmse: metrics.rmse,
              residualStd: metrics.residualStd,
              aic,
            };
          }
        }

        // With damped trend: ETS(A,Ad,A)
        for (const beta of [0.03, 0.1]) {
          let level = firstWeekMean;
          let trend = initTrend;
          const seasonals = [...centeredInitSeasonals];
          const fitted: number[] = [];

          for (let t = 0; t < n; t++) {
            const sIdx = t % period;
            const pred = level + phi * trend + seasonals[sIdx];
            fitted.push(Math.max(0, pred));
            const prevLevel = level;
            level =
              alpha * (series[t] - seasonals[sIdx]) +
              (1 - alpha) * (prevLevel + phi * trend);
            trend = beta * (level - prevLevel) + (1 - beta) * phi * trend;
            seasonals[sIdx] =
              gamma * (series[t] - level) + (1 - gamma) * seasonals[sIdx];
          }

          const metrics = computeMetrics(series.slice(warmup), fitted.slice(warmup));
          const evalN = n - warmup;
          const aic = evalN * Math.log(Math.max(metrics.sse / evalN, 1e-6)) + 2 * 11;

          const forecasts: number[] = [];
          let phiSum = 0;
          for (let h = 1; h <= horizon; h++) {
            phiSum += phi ** h;
            const sIdx = (n + h - 1) % period;
            forecasts.push(round2(Math.max(0, level + phiSum * trend + seasonals[sIdx])));
          }
          const stepStds = Array.from({ length: horizon }, (_, h) =>
            metrics.residualStd *
            Math.sqrt(1 + h * Math.min(0.35, alpha * alpha + beta * 0.3 + gamma * 0.15))
          );

          if (!best || aic < best.aic) {
            best = {
              method: 'ETS',
              detail: `Holt-Winters ETS(A,Ad,A) · α=${alpha}, β=${beta}, γ=${gamma}`,
              fitted,
              forecasts,
              stepStds,
              mape: metrics.mape,
              rmse: metrics.rmse,
              residualStd: metrics.residualStd,
              aic,
            };
          }
        }
      }
    }
  }

  return best ?? fitFallbackSes(series, horizon, 'ETS');
}

function fitFallbackSes(
  series: number[],
  horizon: number,
  method: ForecastMethodUsed
): InternalModelFit {
  const n = series.length;
  const mean = n > 0 ? series.reduce((a, b) => a + b, 0) / n : 0;
  const fitted = new Array(n).fill(mean);
  const metrics = computeMetrics(series, fitted);
  const std = Math.max(metrics.residualStd, mean * 0.12);
  return {
    method,
    detail: 'Fallback Moving Average / SES',
    fitted,
    forecasts: Array.from({ length: horizon }, () => round2(Math.max(0, mean))),
    stepStds: Array.from({ length: horizon }, (_, h) => std * Math.sqrt(1 + h * 0.08)),
    mape: metrics.mape,
    rmse: metrics.rmse,
    residualStd: round2(std),
    aic: Infinity,
    usedFallback: true,
  };
}

export function aggregateForecastWeekly(dailyPoints: ForecastPoint[]): ForecastPoint[] {
  const weeks: ForecastPoint[] = [];
  for (let i = 0; i < dailyPoints.length; i += 7) {
    const slice = dailyPoints.slice(i, i + 7);
    if (slice.length === 0) continue;
    const sumPred = slice.reduce((a, p) => a + p.predicted, 0);
    // Combine per-day standard errors via root-sum-of-squares for interval bounds
    const var80 = slice.reduce((a, p) => {
      const half = (p.upper80 - p.predicted) / Z_CI_80;
      return a + half * half;
    }, 0);
    const stdSum = Math.sqrt(var80);
    const startLabel = formatShortDateId(slice[0].date);
    const endLabel = formatShortDateId(slice[slice.length - 1].date);

    weeks.push({
      date: slice[0].date,
      label: slice.length > 1 ? `${startLabel}–${endLabel}` : startLabel,
      predicted: round2(sumPred),
      lower80: round2(Math.max(0, sumPred - Z_CI_80 * stdSum)),
      upper80: round2(sumPred + Z_CI_80 * stdSum),
      lower95: round2(Math.max(0, sumPred - Z_CI_95 * stdSum)),
      upper95: round2(sumPred + Z_CI_95 * stdSum),
    });
  }
  return weeks;
}

export function aggregateHistoryWeekly(history: SalesPoint[]): Array<{
  date: string;
  label: string;
  qtySold: number;
  daysCount: number;
}> {
  const sorted = [...history].sort((a, b) => a.saleDate.localeCompare(b.saleDate));
  const weeks: Array<{ date: string; label: string; qtySold: number; daysCount: number }> = [];
  // Align buckets from the end so the most recent week is always a complete 7-day window
  const rem = sorted.length % 7;
  let idx = 0;
  if (rem > 0) {
    const head = sorted.slice(0, rem);
    weeks.push({
      date: head[0].saleDate,
      label:
        head.length > 1
          ? `${formatShortDateId(head[0].saleDate)}–${formatShortDateId(head[head.length - 1].saleDate)}`
          : formatShortDateId(head[0].saleDate),
      qtySold: head.reduce((a, r) => a + r.qtySold, 0),
      daysCount: head.length,
    });
    idx = rem;
  }
  for (; idx < sorted.length; idx += 7) {
    const slice = sorted.slice(idx, idx + 7);
    weeks.push({
      date: slice[0].saleDate,
      label: `${formatShortDateId(slice[0].saleDate)}–${formatShortDateId(slice[slice.length - 1].saleDate)}`,
      qtySold: slice.reduce((a, r) => a + r.qtySold, 0),
      daysCount: slice.length,
    });
  }
  return weeks;
}

export interface ComputedForecastOutput {
  methodUsed: ForecastMethodUsed;
  selectionMode: ForecastSelectionMode;
  aggregation: AggregationMode;
  horizonDays: HorizonDays;
  mape: number;
  rmse: number;
  altRmse: number;
  residualStd: number;
  modelDetail: string;
  usedFallback: boolean;
  engineSource: ForecastEngineSource;
  arimaMetrics: { mape: number; rmse: number; detail: string };
  etsMetrics: { mape: number; rmse: number; detail: string };
  points: ForecastPoint[];
  dailyPoints: ForecastPoint[];
}

const DEFAULT_PYTHON_FORECAST_URL = 'http://127.0.0.1:8000';
const DEFAULT_PYTHON_TIMEOUT_MS = 15000;

const pythonForecastResponseSchema = z.object({
  methodUsed: z.enum(['ARIMA', 'ETS']),
  selectionMode: z.enum(['AUTO', 'ARIMA', 'ETS']).optional(),
  horizonDays: z.number().int().positive().optional(),
  mape: z.number().finite(),
  rmse: z.number().finite(),
  altRmse: z.number().finite(),
  residualStd: z.number().finite(),
  modelDetail: z.string().min(1),
  usedFallback: z.boolean().optional().default(false),
  arimaMetrics: z.object({
    mape: z.number().finite(),
    rmse: z.number().finite(),
    detail: z.string(),
  }),
  etsMetrics: z.object({
    mape: z.number().finite(),
    rmse: z.number().finite(),
    detail: z.string(),
  }),
  points: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        forecast: z.number().finite(),
        lower80: z.number().finite(),
        upper80: z.number().finite(),
        lower95: z.number().finite(),
        upper95: z.number().finite(),
      })
    )
    .min(1),
});

function getPythonForecastConfig(): { url: string | null; timeoutMs: number } {
  const rawUrl = (process.env.PYTHON_FORECAST_URL ?? DEFAULT_PYTHON_FORECAST_URL).trim();
  const normalized = rawUrl.replace(/\/+$/, '');
  const disabled =
    !normalized ||
    normalized.toLowerCase() === 'disabled' ||
    normalized.toLowerCase() === 'off' ||
    normalized.toLowerCase() === 'none';

  const rawTimeout = Number(process.env.PYTHON_FORECAST_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(rawTimeout) && rawTimeout >= 500
      ? Math.min(120_000, Math.round(rawTimeout))
      : DEFAULT_PYTHON_TIMEOUT_MS;

  return {
    url: disabled ? null : normalized,
    timeoutMs,
  };
}

export async function isPythonForecastReachable(): Promise<boolean> {
  const { url, timeoutMs } = getPythonForecastConfig();
  if (!url) return false;
  try {
    const res = await fetch(`${url}/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(Math.min(timeoutMs, 2500)),
    });
    // Only treat connection/network errors or 5xx/408 as unreachable; 404 still allows /forecast probe
    return res.ok || res.status === 404;
  } catch {
    return false;
  }
}

export async function runForecastWithPythonFallback(
  history: SalesPoint[],
  options: {
    selectionMode: ForecastSelectionMode;
    aggregation: AggregationMode;
    horizonDays: HorizonDays;
    referenceDate?: string;
    productLabel?: string;
    skipPythonProbe?: boolean;
  }
): Promise<ComputedForecastOutput> {
  const sorted = [...history].sort((a, b) => a.saleDate.localeCompare(b.saleDate));
  const label = options.productLabel ?? 'unknown';
  const { url, timeoutMs } = getPythonForecastConfig();

  if (options.skipPythonProbe || !url || sorted.length === 0) {
    const reason = !url
      ? 'python-url-disabled'
      : sorted.length === 0
        ? 'empty-history'
        : 'batch-service-unreachable';
    const fallback = runForecastEngine(sorted, options);
    console.info(
      `[Forecast] source=ts-fallback product="${label}" mode=${options.selectionMode} method=${fallback.methodUsed} horizon=${options.horizonDays} rmse=${fallback.rmse} reason=${reason}`
    );
    return fallback;
  }

  try {
    const res = await fetch(`${url}/forecast`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        history: sorted.map((p) => ({
          date: p.saleDate,
          qty: Math.max(0, Number(p.qtySold) || 0),
        })),
        horizonDays: options.horizonDays,
        selectionMode: options.selectionMode,
        referenceDate: options.referenceDate,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const rawJson: unknown = await res.json();
    const parsed = pythonForecastResponseSchema.safeParse(rawJson);
    if (!parsed.success) {
      throw new Error('Invalid response schema from Python forecast service');
    }

    const py = parsed.data;
    const dailyPoints: ForecastPoint[] = py.points.slice(0, options.horizonDays).map((pt) => ({
      date: pt.date,
      label: formatShortDateId(pt.date),
      predicted: round2(Math.max(0, pt.forecast)),
      lower80: round2(Math.max(0, pt.lower80)),
      upper80: round2(Math.max(0, pt.upper80)),
      lower95: round2(Math.max(0, pt.lower95)),
      upper95: round2(Math.max(0, pt.upper95)),
    }));

    if (dailyPoints.length !== options.horizonDays) {
      throw new Error(
        `Point count mismatch (expected ${options.horizonDays}, got ${dailyPoints.length})`
      );
    }

    const points =
      options.aggregation === 'weekly'
        ? aggregateForecastWeekly(dailyPoints)
        : dailyPoints;

    const output: ComputedForecastOutput = {
      methodUsed: py.methodUsed,
      selectionMode: options.selectionMode,
      aggregation: options.aggregation,
      horizonDays: options.horizonDays,
      mape: round2(Math.max(0, py.mape)),
      rmse: round2(Math.max(0, py.rmse)),
      altRmse: round2(Math.max(0, py.altRmse)),
      residualStd: round2(Math.max(0, py.residualStd)),
      modelDetail: py.modelDetail,
      usedFallback: Boolean(py.usedFallback),
      engineSource: 'python-service',
      arimaMetrics: {
        mape: round2(Math.max(0, py.arimaMetrics.mape)),
        rmse: round2(Math.max(0, py.arimaMetrics.rmse)),
        detail: py.arimaMetrics.detail,
      },
      etsMetrics: {
        mape: round2(Math.max(0, py.etsMetrics.mape)),
        rmse: round2(Math.max(0, py.etsMetrics.rmse)),
        detail: py.etsMetrics.detail,
      },
      points,
      dailyPoints,
    };

    console.info(
      `[Forecast] source=python-service product="${label}" mode=${options.selectionMode} method=${output.methodUsed} (${output.modelDetail}) horizon=${options.horizonDays} rmse=${output.rmse}`
    );
    return output;
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : String(error);
    const fallback = runForecastEngine(sorted, options);
    console.warn(
      `[Forecast] source=ts-fallback product="${label}" mode=${options.selectionMode} method=${fallback.methodUsed} horizon=${options.horizonDays} rmse=${fallback.rmse} reason="${reason}"`
    );
    return fallback;
  }
}

export function runForecastEngine(
  history: SalesPoint[],
  options: {
    selectionMode: ForecastSelectionMode;
    aggregation: AggregationMode;
    horizonDays: HorizonDays;
    referenceDate?: string;
  }
): ComputedForecastOutput {
  const sorted = [...history].sort((a, b) => a.saleDate.localeCompare(b.saleDate));
  const values = sorted.map((p) => Math.max(0, Number(p.qtySold) || 0));
  const lastSaleDate =
    sorted.length > 0 ? sorted[sorted.length - 1].saleDate : options.referenceDate ?? todayIso();

  // Check if series is completely flat
  const uniqueCount = new Set(values).size;
  const arimaFit =
    uniqueCount <= 1 || values.length < 6
      ? fitFallbackSes(values, options.horizonDays, 'ARIMA')
      : fitAutoArima(values, options.horizonDays);
  const etsFit =
    uniqueCount <= 1 || values.length < 6
      ? fitFallbackSes(values, options.horizonDays, 'ETS')
      : fitEts(values, options.horizonDays);

  let chosen: InternalModelFit;
  let alt: InternalModelFit;

  if (options.selectionMode === 'ARIMA') {
    chosen = arimaFit;
    alt = etsFit;
  } else if (options.selectionMode === 'ETS') {
    chosen = etsFit;
    alt = arimaFit;
  } else {
    // AUTO: select model with lower RMSE per RANCANGAN_SISTEM.md Section 5.1
    if (arimaFit.rmse <= etsFit.rmse) {
      chosen = arimaFit;
      alt = etsFit;
    } else {
      chosen = etsFit;
      alt = arimaFit;
    }
  }

  const dailyPoints: ForecastPoint[] = chosen.forecasts.map((pred, idx) => {
    const date = addDaysIso(lastSaleDate, idx + 1);
    const std = chosen.stepStds[idx] ?? chosen.residualStd;
    return {
      date,
      label: formatShortDateId(date),
      predicted: round2(pred),
      lower80: round2(Math.max(0, pred - Z_CI_80 * std)),
      upper80: round2(pred + Z_CI_80 * std),
      lower95: round2(Math.max(0, pred - Z_CI_95 * std)),
      upper95: round2(pred + Z_CI_95 * std),
    };
  });

  const points =
    options.aggregation === 'weekly'
      ? aggregateForecastWeekly(dailyPoints)
      : dailyPoints;

  return {
    methodUsed: chosen.method,
    selectionMode: options.selectionMode,
    aggregation: options.aggregation,
    horizonDays: options.horizonDays,
    mape: chosen.mape,
    rmse: chosen.rmse,
    altRmse: alt.rmse,
    residualStd: chosen.residualStd,
    modelDetail: chosen.detail,
    usedFallback: Boolean(chosen.usedFallback),
    engineSource: 'ts-fallback',
    arimaMetrics: {
      mape: arimaFit.mape,
      rmse: arimaFit.rmse,
      detail: arimaFit.detail,
    },
    etsMetrics: {
      mape: etsFit.mape,
      rmse: etsFit.rmse,
      detail: etsFit.detail,
    },
    points,
    dailyPoints,
  };
}
