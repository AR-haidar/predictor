import type { SalesPoint } from '../shared/types';

const MONTHS_ID = [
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

const WEEKDAYS_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export function formatDateId(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${String(d).padStart(2, '0')} ${MONTHS_ID[m - 1] ?? ''} ${y}`;
}

export function formatShortDateId(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!m || !d) return iso;
  return `${String(d).padStart(2, '0')} ${MONTHS_ID[m - 1] ?? ''}`;
}

export function formatDayNameId(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '—';
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return WEEKDAYS_ID[dow] ?? '—';
}

export function getBusiestWeekdaysId(sales: SalesPoint[]): string | null {
  if (!sales || sales.length < 7) return null;
  const totals = new Array(7).fill(0);
  const counts = new Array(7).fill(0);

  for (const s of sales) {
    if (s.isGapFilled) continue;
    const [y, m, d] = s.saleDate.slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) continue;
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    totals[dow] += s.qtySold;
    counts[dow] += 1;
  }

  const avgs = totals
    .map((sum, dow) => ({
      dow,
      name: WEEKDAYS_ID[dow],
      avg: counts[dow] > 0 ? sum / counts[dow] : 0,
    }))
    .filter((item) => item.avg > 0);

  if (avgs.length < 2) return null;
  avgs.sort((a, b) => b.avg - a.avg);

  const overallAvg = avgs.reduce((acc, x) => acc + x.avg, 0) / avgs.length;
  // If demand is almost completely flat across weekdays, note it naturally
  if (avgs[0].avg < overallAvg * 1.05) {
    return null;
  }

  const topTwo = [avgs[0], avgs[1]];
  // Order Saturday & Sunday naturally when they are the top two
  if (
    (topTwo[0].dow === 0 && topTwo[1].dow === 6) ||
    (topTwo[0].dow === 6 && topTwo[1].dow === 0)
  ) {
    return 'Sabtu & Minggu';
  }
  return `${topTwo[0].name} & ${topTwo[1].name}`;
}

export function getAccuracySummaryId(mape: number): {
  scorePct: number;
  label: string;
  tone: 'success' | 'warning' | 'muted';
} {
  const safeMape = Number.isFinite(mape) ? Math.max(0, mape) : 0;
  const scorePct = Math.max(5, Math.min(99, Math.round(100 - safeMape)));

  if (safeMape <= 10) {
    return { scorePct, label: 'Sangat Cocok', tone: 'success' };
  }
  if (safeMape <= 20) {
    return { scorePct, label: 'Cocok', tone: 'success' };
  }
  if (safeMape <= 35) {
    return { scorePct, label: 'Cukup Cocok', tone: 'warning' };
  }
  return { scorePct, label: 'Masih Naik-Turun', tone: 'muted' };
}

export function formatInt(val: number): string {
  if (!Number.isFinite(val)) return '0';
  return Math.round(val).toLocaleString('id-ID');
}

export function formatDecimal(val: number, digits = 1): string {
  if (!Number.isFinite(val)) return '0';
  return val.toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatDaysUntilExpired(days: number | null): string {
  if (days === null) return 'Tidak ada batas';
  if (days < 0) return `Lewat ${Math.abs(days)} hari lalu`;
  if (days === 0) return 'Habis hari ini';
  return `Sisa ${days} hari lagi`;
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file dari perangkat Anda.'));
    reader.readAsDataURL(file);
  });
}
