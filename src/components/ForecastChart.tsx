import { useMemo } from 'react';
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartData,
  type ChartOptions,
  type Plugin,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import type {
  AggregationMode,
  ForecastPoint,
  SalesPoint,
} from '../shared/types';
import { formatDayNameId, formatInt, formatShortDateId } from '../lib/format';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend
);

interface WeeklyHistoryPoint {
  date: string;
  label: string;
  qtySold: number;
  daysCount: number;
}

interface ForecastChartProps {
  productName: string;
  unit: string;
  aggregation: AggregationMode;
  salesDaily: SalesPoint[];
  salesWeekly: WeeklyHistoryPoint[];
  forecastPoints: ForecastPoint[];
  showCi80?: boolean;
  showCi95?: boolean;
}

export function ForecastChart({
  productName,
  unit,
  aggregation,
  salesDaily,
  salesWeekly,
  forecastPoints,
  showCi80 = true,
  showCi95 = false,
}: ForecastChartProps) {
  const {
    labels,
    dayNames,
    histSeries,
    gapFilledFlags,
    fcSeries,
    lower80Series,
    upper80Series,
    lower95Series,
    upper95Series,
    splitIndex,
    ariaSummary,
  } = useMemo(() => {
    const histItems =
      aggregation === 'weekly'
        ? salesWeekly.map((w) => ({
            label: w.label,
            dayName: '',
            value: w.qtySold,
            isGapFilled: false,
          }))
        : salesDaily.map((d) => ({
            label: formatShortDateId(d.saleDate),
            dayName: formatDayNameId(d.saleDate),
            value: d.qtySold,
            isGapFilled: d.isGapFilled,
          }));

    const hLen = histItems.length;
    const fLen = forecastPoints.length;
    const totalLen = hLen + fLen;

    const allLabels = [
      ...histItems.map((h) => h.label),
      ...forecastPoints.map((f) => f.label),
    ];

    const allDayNames = [
      ...histItems.map((h) => h.dayName),
      ...forecastPoints.map((f) =>
        aggregation === 'daily' ? formatDayNameId(f.date) : ''
      ),
    ];

    const histArr: Array<number | null> = new Array(totalLen).fill(null);
    const gapFlags: boolean[] = new Array(totalLen).fill(false);
    for (let i = 0; i < hLen; i++) {
      histArr[i] = histItems[i].value;
      gapFlags[i] = histItems[i].isGapFilled;
    }

    const fcArr: Array<number | null> = new Array(totalLen).fill(null);
    const l80: Array<number | null> = new Array(totalLen).fill(null);
    const u80: Array<number | null> = new Array(totalLen).fill(null);
    const l95: Array<number | null> = new Array(totalLen).fill(null);
    const u95: Array<number | null> = new Array(totalLen).fill(null);

    // Anchor forecast line directly to the last recorded sales point
    if (hLen > 0 && fLen > 0) {
      const anchor = histItems[hLen - 1].value;
      fcArr[hLen - 1] = anchor;
      l80[hLen - 1] = anchor;
      u80[hLen - 1] = anchor;
      l95[hLen - 1] = anchor;
      u95[hLen - 1] = anchor;
    }

    for (let j = 0; j < fLen; j++) {
      const idx = hLen + j;
      fcArr[idx] = forecastPoints[j].predicted;
      l80[idx] = forecastPoints[j].lower80;
      u80[idx] = forecastPoints[j].upper80;
      l95[idx] = forecastPoints[j].lower95;
      u95[idx] = forecastPoints[j].upper95;
    }

    const totalFc = forecastPoints.reduce((a, p) => a + p.predicted, 0);
    const avgHist =
      hLen > 0 ? histItems.reduce((a, h) => a + h.value, 0) / hLen : 0;

    const unitPeriod = aggregation === 'weekly' ? 'minggu' : 'hari';
    const summary = `Grafik perkiraan laku ${productName} per ${unitPeriod}. Rata-rata terjual sebelumnya sekitar ${formatInt(
      avgHist
    )} ${unit} per ${unitPeriod}. Perkiraan total untuk ${fLen} ${unitPeriod} ke depan sekitar ${formatInt(
      totalFc
    )} ${unit}.`;

    return {
      labels: allLabels,
      dayNames: allDayNames,
      histSeries: histArr,
      gapFilledFlags: gapFlags,
      fcSeries: fcArr,
      lower80Series: l80,
      upper80Series: u80,
      lower95Series: l95,
      upper95Series: u95,
      splitIndex: Math.max(0, hLen - 1),
      ariaSummary: summary,
    };
  }, [productName, unit, aggregation, salesDaily, salesWeekly, forecastPoints]);

  const splitLinePlugin = useMemo<Plugin<'line'>>(
    () => ({
      id: 'predictorTodayLine',
      afterDatasetsDraw(chart) {
        const { ctx, chartArea, scales } = chart;
        const xScale = scales.x;
        if (!xScale || !chartArea || splitIndex <= 0) return;
        const xPos = xScale.getPixelForValue(splitIndex);
        if (!Number.isFinite(xPos)) return;

        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = 'rgba(3, 7, 18, 0.35)';
        ctx.lineWidth = 1.25;
        ctx.moveTo(xPos, chartArea.top);
        ctx.lineTo(xPos, chartArea.bottom);
        ctx.stroke();
        ctx.setLineDash([]);

        const badgeText = 'HARI INI';
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        const textWidth = ctx.measureText(badgeText).width;
        const padX = 6;
        const boxW = textWidth + padX * 2;
        const boxH = 18;
        const clampedX = Math.min(
          Math.max(xPos - boxW / 2, chartArea.left),
          chartArea.right - boxW
        );

        ctx.fillStyle = '#030712';
        ctx.beginPath();
        ctx.roundRect(clampedX, chartArea.top - 22, boxW, boxH, 4);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, clampedX + boxW / 2, chartArea.top - 13);
        ctx.restore();
      },
    }),
    [splitIndex]
  );

  const chartData = useMemo<ChartData<'line'>>(() => {
    const datasets: ChartData<'line'>['datasets'] = [];

    if (showCi95) {
      datasets.push({
        label: '_ci95_lower',
        data: lower95Series,
        borderColor: 'rgba(11, 122, 85, 0)',
        backgroundColor: 'transparent',
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: false,
        tension: 0.24,
      });
      datasets.push({
        label: 'Kisaran Ekstrem (95%)',
        data: upper95Series,
        borderColor: 'rgba(11, 122, 85, 0.22)',
        borderWidth: 1,
        borderDash: [2, 3],
        backgroundColor: 'rgba(11, 122, 85, 0.08)',
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: '-1',
        tension: 0.24,
      });
    }

    if (showCi80) {
      datasets.push({
        label: '_ci80_lower',
        data: lower80Series,
        borderColor: 'rgba(11, 122, 85, 0)',
        backgroundColor: 'transparent',
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: false,
        tension: 0.24,
      });
      datasets.push({
        label: 'Kisaran Ramai – Sepi',
        data: upper80Series,
        borderColor: 'rgba(11, 122, 85, 0.28)',
        borderWidth: 1,
        backgroundColor: 'rgba(11, 122, 85, 0.14)',
        pointRadius: 0,
        pointHoverRadius: 0,
        fill: '-1',
        tension: 0.24,
      });
    }

    datasets.push({
      label: 'Catatan Penjualan Kemarin',
      data: histSeries,
      borderColor: '#00598a',
      backgroundColor: '#00a6f4',
      borderWidth: 2.25,
      pointRadius: (ctx) => {
        const idx = ctx.dataIndex;
        if (gapFilledFlags[idx]) return 4.5;
        return aggregation === 'weekly' ? 4.5 : 2.2;
      },
      pointBackgroundColor: (ctx) =>
        gapFilledFlags[ctx.dataIndex] ? '#fffbeb' : '#00a6f4',
      pointBorderColor: (ctx) =>
        gapFilledFlags[ctx.dataIndex] ? '#d97706' : '#00598a',
      pointBorderWidth: 1.5,
      pointHoverRadius: 5.5,
      tension: 0.18,
    });

    datasets.push({
      label: 'Perkiraan Laku ke Depan',
      data: fcSeries,
      borderColor: '#0b7a55',
      backgroundColor: '#0b7a55',
      borderWidth: 3.25,
      pointRadius: (ctx) => {
        if (ctx.dataIndex === splitIndex) return 0;
        return aggregation === 'weekly' ? 5 : 3;
      },
      pointBackgroundColor: '#0b7a55',
      pointBorderColor: '#ffffff',
      pointBorderWidth: 1.5,
      pointHoverRadius: 6,
      tension: 0.24,
    });

    return { labels, datasets };
  }, [
    labels,
    histSeries,
    gapFilledFlags,
    fcSeries,
    lower80Series,
    upper80Series,
    lower95Series,
    upper95Series,
    showCi80,
    showCi95,
    aggregation,
    splitIndex,
  ]);

  const options = useMemo<ChartOptions<'line'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: { top: 28, right: 12, bottom: 4, left: 4 },
      },
      interaction: {
        mode: 'index',
        intersect: false,
      },
      plugins: {
        legend: {
          position: 'bottom',
          align: 'start',
          labels: {
            filter: (item) => !item.text.startsWith('_'),
            usePointStyle: true,
            boxWidth: 10,
            boxHeight: 10,
            padding: 18,
            color: '#030712',
            font: {
              family: '"Inter", sans-serif',
              size: 13,
              weight: 500,
            },
          },
        },
        tooltip: {
          backgroundColor: '#030712',
          titleColor: '#ffffff',
          bodyColor: '#f4f4f5',
          borderColor: 'rgba(255,255,255,0.12)',
          borderWidth: 1,
          padding: 13,
          cornerRadius: 10,
          displayColors: true,
          titleFont: {
            family: '"Inter", sans-serif',
            size: 13,
            weight: 600,
          },
          bodyFont: {
            family: '"Inter", sans-serif',
            size: 12.5,
            weight: 400,
          },
          callbacks: {
            title: (items) => {
              const first = items[0];
              if (!first) return '';
              const idx = first.dataIndex;
              const day = dayNames[idx] ? ` (${dayNames[idx]})` : '';
              if (idx < splitIndex) return `${first.label}${day} · Catatan Kemarin`;
              if (idx === splitIndex) return `${first.label}${day} · Catatan Terakhir`;
              return `${first.label}${day} · Perkiraan`;
            },
            label: (ctx) => {
              const dsLabel = ctx.dataset.label ?? '';
              if (dsLabel.startsWith('_')) return '';
              const idx = ctx.dataIndex;
              const val = ctx.parsed.y;
              if (val === null || val === undefined) return '';

              if (dsLabel.startsWith('Catatan Penjualan')) {
                const suffix = gapFilledFlags[idx] ? ' (toko tutup / dihitung 0)' : '';
                return ` Terjual: ${formatInt(val)} ${unit}${suffix}`;
              }

              if (dsLabel.startsWith('Perkiraan Laku')) {
                if (idx === splitIndex) return '';
                return ` Perkiraan laku: ${formatInt(val)} ${unit}`;
              }

              if (dsLabel.startsWith('Kisaran Ramai')) {
                if (idx <= splitIndex) return '';
                const lo = lower80Series[idx];
                const hi = upper80Series[idx];
                if (lo == null || hi == null) return '';
                return ` Kisaran sepi – ramai: ${formatInt(lo)} – ${formatInt(hi)} ${unit}`;
              }

              if (dsLabel.includes('Ekstrem')) {
                if (idx <= splitIndex) return '';
                const lo = lower95Series[idx];
                const hi = upper95Series[idx];
                if (lo == null || hi == null) return '';
                return ` Kisaran ekstrem (95%): ${formatInt(lo)} – ${formatInt(hi)} ${unit}`;
              }

              return '';
            },
          },
        },
      },
      scales: {
        x: {
          grid: {
            display: false,
          },
          ticks: {
            color: '#4a5565',
            maxRotation: 0,
            autoSkip: true,
            maxTicksLimit: aggregation === 'weekly' ? 12 : 9,
            font: {
              family: '"Inter", sans-serif',
              size: 12,
            },
          },
          border: {
            color: '#d9dadc',
          },
        },
        y: {
          beginAtZero: true,
          grid: {
            color: '#ececef',
          },
          ticks: {
            color: '#4a5565',
            precision: 0,
            font: {
              family: '"IBM Plex Mono", monospace',
              size: 12,
            },
          },
          title: {
            display: true,
            text: `Jumlah (${unit})`,
            color: '#4a5565',
            font: {
              family: '"Inter", sans-serif',
              size: 12,
              weight: 500,
            },
          },
          border: {
            display: false,
          },
        },
      },
    }),
    [
      aggregation,
      dayNames,
      gapFilledFlags,
      lower80Series,
      lower95Series,
      splitIndex,
      unit,
      upper80Series,
      upper95Series,
    ]
  );

  return (
    <div
      role="img"
      aria-label={ariaSummary}
      className="w-full h-[320px] sm:h-[390px] lg:h-[420px]"
    >
      <Line
        key={`${productName}-${aggregation}-${showCi80}-${showCi95}-${splitIndex}`}
        data={chartData}
        options={options}
        plugins={[splitLinePlugin]}
      />
    </div>
  );
}
