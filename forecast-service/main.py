from __future__ import annotations

import logging
import math
import warnings
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Literal, Optional

import numpy as np
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, Field
from statsmodels.tsa.arima.model import ARIMA
from statsmodels.tsa.holtwinters import ExponentialSmoothing

try:
    import pmdarima as pm  # type: ignore

    HAS_PMDARIMA = True
except ImportError:
    pm = None
    HAS_PMDARIMA = False

warnings.filterwarnings("ignore")

logger = logging.getLogger("predictor.forecast")
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

Z_CI_80 = 1.28
Z_CI_95 = 1.96


class HistoryPoint(BaseModel):
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    qty: float = Field(..., ge=0)


class ForecastRequest(BaseModel):
    history: list[HistoryPoint] = Field(..., min_length=1)
    horizonDays: int = Field(..., ge=1, le=90)
    selectionMode: Literal["AUTO", "ARIMA", "ETS"] = "AUTO"
    referenceDate: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")


class ModelMetrics(BaseModel):
    mape: float
    rmse: float
    detail: str


class DailyForecastPoint(BaseModel):
    date: str
    forecast: float
    lower80: float
    upper80: float
    lower95: float
    upper95: float


class ForecastResponse(BaseModel):
    methodUsed: Literal["ARIMA", "ETS"]
    selectionMode: Literal["AUTO", "ARIMA", "ETS"]
    horizonDays: int
    mape: float
    rmse: float
    altRmse: float
    residualStd: float
    modelDetail: str
    usedFallback: bool
    arimaMetrics: ModelMetrics
    etsMetrics: ModelMetrics
    points: list[DailyForecastPoint]


@dataclass
class FitOutput:
    method: Literal["ARIMA", "ETS"]
    detail: str
    forecasts: np.ndarray
    mape: float
    rmse: float
    residual_std: float
    aic: float
    used_fallback: bool = False


def round2(value: float) -> float:
    if not math.isfinite(value):
        return 0.0
    return round(float(value), 2)


def compute_metrics(actual: np.ndarray, fitted: np.ndarray) -> tuple[float, float, float]:
    n = len(actual)
    if n == 0:
        return 0.0, 0.0, 0.0

    safe_fitted = np.where(np.isfinite(fitted), fitted, float(np.mean(actual)))
    residuals = actual - safe_fitted
    mse = float(np.mean(residuals ** 2))
    rmse = math.sqrt(max(mse, 0.0))

    pos_mask = actual > 0
    if np.any(pos_mask):
        mape = float(np.mean(np.abs(residuals[pos_mask] / actual[pos_mask])) * 100.0)
        mape = min(mape, 999.99)
    else:
        mape = 0.0

    if n > 1:
        residual_std = float(np.std(residuals, ddof=1))
    else:
        residual_std = rmse

    if not math.isfinite(residual_std):
        residual_std = rmse

    return round2(mape), round2(rmse), round2(max(0.0, residual_std))


def prepare_daily_series(
    history: list[HistoryPoint], reference_date: Optional[str]
) -> tuple[np.ndarray, date]:
    df = pd.DataFrame([{"date": p.date, "qty": max(0.0, float(p.qty))} for p in history])
    df["date"] = pd.to_datetime(df["date"], format="%Y-%m-%d")
    grouped = df.groupby("date", as_index=True)["qty"].sum().sort_index()

    start_dt = grouped.index.min()
    end_dt = grouped.index.max()
    full_index = pd.date_range(start=start_dt, end=end_dt, freq="D")
    daily = grouped.reindex(full_index, fill_value=0.0)

    if len(daily) > 0:
        last_date = end_dt.date()
    elif reference_date:
        last_date = datetime.strptime(reference_date, "%Y-%m-%d").date()
    else:
        last_date = date.today()

    return daily.to_numpy(dtype=float), last_date


def fit_flat_fallback(
    values: np.ndarray, horizon: int, method: Literal["ARIMA", "ETS"], detail: str
) -> FitOutput:
    mean_val = max(0.0, float(np.mean(values))) if len(values) > 0 else 0.0
    fitted = np.full(len(values), mean_val, dtype=float)
    mape, rmse, residual_std = compute_metrics(values, fitted)
    if residual_std == 0.0 and mean_val > 0.0:
        residual_std = round2(max(0.5, mean_val * 0.05))
    forecasts = np.full(horizon, round2(mean_val), dtype=float)
    return FitOutput(
        method=method,
        detail=detail,
        forecasts=forecasts,
        mape=mape,
        rmse=rmse,
        residual_std=residual_std,
        aic=float("inf"),
        used_fallback=True,
    )


def fit_ets(values: np.ndarray, horizon: int) -> FitOutput:
    n = len(values)
    if n < 4 or len(set(values.tolist())) <= 1:
        return fit_flat_fallback(values, horizon, "ETS", "ETS Fallback (Data Pendek/Konstan)")

    candidates: list[tuple[str, dict]] = []
    if n >= 14:
        candidates.append(
            (
                "ETS(A,Ad,A)[7]",
                {
                    "trend": "add",
                    "damped_trend": True,
                    "seasonal": "add",
                    "seasonal_periods": 7,
                },
            )
        )
        candidates.append(
            (
                "ETS(A,A,A)[7]",
                {
                    "trend": "add",
                    "damped_trend": False,
                    "seasonal": "add",
                    "seasonal_periods": 7,
                },
            )
        )
        candidates.append(
            (
                "ETS(A,N,A)[7]",
                {
                    "trend": None,
                    "seasonal": "add",
                    "seasonal_periods": 7,
                },
            )
        )

    candidates.extend(
        [
            ("ETS(A,Ad,N)", {"trend": "add", "damped_trend": True, "seasonal": None}),
            ("ETS(A,A,N)", {"trend": "add", "damped_trend": False, "seasonal": None}),
            ("ETS(A,N,N)", {"trend": None, "seasonal": None}),
        ]
    )

    best: Optional[FitOutput] = None
    best_score = float("inf")

    for label, kwargs in candidates:
        try:
            model = ExponentialSmoothing(
                values,
                initialization_method="estimated",
                **kwargs,
            )
            fitted_model = model.fit(optimized=True)
            fitted_vals = np.asarray(fitted_model.fittedvalues, dtype=float)
            preds = np.asarray(fitted_model.forecast(horizon), dtype=float)
            if not np.all(np.isfinite(preds)):
                continue

            mape, rmse, residual_std = compute_metrics(values, fitted_vals)
            aic = float(getattr(fitted_model, "aic", float("inf")))
            score = aic if math.isfinite(aic) else rmse

            if best is None or score < best_score:
                best_score = score
                best = FitOutput(
                    method="ETS",
                    detail=label,
                    forecasts=np.maximum(0.0, preds),
                    mape=mape,
                    rmse=rmse,
                    residual_std=residual_std,
                    aic=aic,
                    used_fallback=False,
                )
        except Exception:
            continue

    if best is not None:
        return best
    return fit_flat_fallback(values, horizon, "ETS", "ETS Fallback (SES)")


def fit_auto_arima(values: np.ndarray, horizon: int) -> FitOutput:
    n = len(values)
    if n < 6 or len(set(values.tolist())) <= 1:
        return fit_flat_fallback(values, horizon, "ARIMA", "ARIMA Fallback (Data Pendek/Konstan)")

    # 1. Try pmdarima.auto_arima when installed and series length is sufficient
    if HAS_PMDARIMA and pm is not None and n >= 10:
        try:
            use_seasonal = n >= 14
            arima_model = pm.auto_arima(
                values,
                seasonal=use_seasonal,
                m=7 if use_seasonal else 1,
                stepwise=True,
                suppress_warnings=True,
                error_action="ignore",
                max_p=3,
                max_q=3,
                max_d=1,
                max_P=1,
                max_Q=1,
                max_D=1,
            )
            fitted_vals = np.asarray(arima_model.predict_in_sample(), dtype=float)
            preds = np.asarray(arima_model.predict(n_periods=horizon), dtype=float)
            if np.all(np.isfinite(preds)):
                order = getattr(arima_model, "order", (1, 0, 1))
                s_order = getattr(arima_model, "seasonal_order", (0, 0, 0, 0))
                detail = (
                    f"Auto-ARIMA{order}x{s_order}"
                    if use_seasonal and s_order[:3] != (0, 0, 0)
                    else f"Auto-ARIMA{order}"
                )
                mape, rmse, residual_std = compute_metrics(values, fitted_vals)
                aic_fn = getattr(arima_model, "aic", None)
                aic = float(aic_fn()) if callable(aic_fn) else float("inf")
                return FitOutput(
                    method="ARIMA",
                    detail=detail,
                    forecasts=np.maximum(0.0, preds),
                    mape=mape,
                    rmse=rmse,
                    residual_std=residual_std,
                    aic=aic,
                    used_fallback=False,
                )
        except Exception as exc:
            logger.debug("pmdarima fallback triggered: %s", exc)

    # 2. Fallback to statsmodels ARIMA grid selection
    orders: list[tuple[tuple[int, int, int], tuple[int, int, int, int]]] = [
        ((1, 0, 1), (0, 0, 0, 0)),
        ((1, 1, 1), (0, 0, 0, 0)),
        ((1, 0, 0), (0, 0, 0, 0)),
        ((0, 1, 1), (0, 0, 0, 0)),
        ((0, 0, 1), (0, 0, 0, 0)),
    ]
    if n >= 14:
        orders.insert(0, ((1, 0, 1), (1, 0, 0, 7)))

    best: Optional[FitOutput] = None
    best_score = float("inf")

    for order, seasonal_order in orders:
        try:
            model = ARIMA(
                values,
                order=order,
                seasonal_order=seasonal_order if seasonal_order[3] > 0 else (0, 0, 0, 0),
                enforce_stationarity=False,
                enforce_invertibility=False,
            )
            res = model.fit()
            fitted_vals = np.asarray(res.fittedvalues, dtype=float)
            preds = np.asarray(res.forecast(steps=horizon), dtype=float)
            if not np.all(np.isfinite(preds)):
                continue

            mape, rmse, residual_std = compute_metrics(values, fitted_vals)
            aic = float(getattr(res, "aic", float("inf")))
            score = aic if math.isfinite(aic) else rmse

            label = (
                f"ARIMA{order}x{seasonal_order}"
                if seasonal_order[3] > 0
                else f"ARIMA{order}"
            )
            if best is None or score < best_score:
                best_score = score
                best = FitOutput(
                    method="ARIMA",
                    detail=label,
                    forecasts=np.maximum(0.0, preds),
                    mape=mape,
                    rmse=rmse,
                    residual_std=residual_std,
                    aic=aic,
                    used_fallback=False,
                )
        except Exception:
            continue

    if best is not None:
        return best
    return fit_flat_fallback(values, horizon, "ARIMA", "ARIMA Fallback (SES)")


app = FastAPI(
    title="Predictor Forecast Microservice",
    version="1.0.0",
    description="Microservice peramalan deret waktu (Auto-ARIMA & Holt-Winters / ETS) untuk aplikasi Predictor UMKM.",
)


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "service": "predictor-forecast-service",
        "libraries": {
            "statsmodels": True,
            "pmdarima": HAS_PMDARIMA,
        },
    }


@app.post("/forecast", response_model=ForecastResponse)
def forecast(req: ForecastRequest) -> ForecastResponse:
    values, last_date = prepare_daily_series(req.history, req.referenceDate)

    arima_fit = fit_auto_arima(values, req.horizonDays)
    ets_fit = fit_ets(values, req.horizonDays)

    if req.selectionMode == "ARIMA":
        chosen, alt = arima_fit, ets_fit
    elif req.selectionMode == "ETS":
        chosen, alt = ets_fit, arima_fit
    else:
        if arima_fit.rmse <= ets_fit.rmse:
            chosen, alt = arima_fit, ets_fit
        else:
            chosen, alt = ets_fit, arima_fit

    points: list[DailyForecastPoint] = []
    for idx in range(req.horizonDays):
        step = idx + 1
        target_date = (last_date + timedelta(days=step)).isoformat()
        pred = max(0.0, float(chosen.forecasts[idx]))
        sigma_h = max(0.0, chosen.residual_std) * math.sqrt(step)

        points.append(
            DailyForecastPoint(
                date=target_date,
                forecast=round2(pred),
                lower80=round2(max(0.0, pred - Z_CI_80 * sigma_h)),
                upper80=round2(pred + Z_CI_80 * sigma_h),
                lower95=round2(max(0.0, pred - Z_CI_95 * sigma_h)),
                upper95=round2(pred + Z_CI_95 * sigma_h),
            )
        )

    logger.info(
        "Forecast completed mode=%s chosen=%s (%s) horizon=%d n=%d rmse=%.2f mape=%.2f",
        req.selectionMode,
        chosen.method,
        chosen.detail,
        req.horizonDays,
        len(values),
        chosen.rmse,
        chosen.mape,
    )

    return ForecastResponse(
        methodUsed=chosen.method,
        selectionMode=req.selectionMode,
        horizonDays=req.horizonDays,
        mape=chosen.mape,
        rmse=chosen.rmse,
        altRmse=alt.rmse,
        residualStd=chosen.residual_std,
        modelDetail=chosen.detail,
        usedFallback=chosen.used_fallback,
        arimaMetrics=ModelMetrics(
            mape=arima_fit.mape,
            rmse=arima_fit.rmse,
            detail=arima_fit.detail,
        ),
        etsMetrics=ModelMetrics(
            mape=ets_fit.mape,
            rmse=ets_fit.rmse,
            detail=ets_fit.detail,
        ),
        points=points,
    )
