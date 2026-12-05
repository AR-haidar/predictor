import {
  AlertOctagon,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Minus,
} from 'lucide-react';
import type { StockStatus } from '../shared/types';

export function StockStatusBadge({
  status,
  compact = false,
}: {
  status: StockStatus;
  compact?: boolean;
}) {
  const padding = compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm';

  if (status === 'SEGERA_BELANJA') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap bg-[#fef2f2] text-[#991b1b] border border-[#fecaca] ${padding}`}
      >
        <AlertOctagon className="w-3.5 h-3.5 text-[#dc2626] shrink-0" aria-hidden="true" />
        <span>Segera Belanja</span>
      </span>
    );
  }

  if (status === 'STOK_MENIPIS') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap bg-[#fffbeb] text-[#92400e] border border-[#fde68a] ${padding}`}
      >
        <AlertTriangle className="w-3.5 h-3.5 text-[#d97706] shrink-0" aria-hidden="true" />
        <span>Hampir Habis</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0] ${padding}`}
    >
      <CheckCircle2 className="w-3.5 h-3.5 text-[#0b7a55] shrink-0" aria-hidden="true" />
      <span>Stok Aman</span>
    </span>
  );
}

export function ExpiryStatusBadge({
  status,
  daysUntilExpired,
}: {
  status: 'EXPIRED' | 'NEAR_EXPIRED' | 'SAFE' | 'NO_EXPIRY';
  daysUntilExpired: number | null;
}) {
  if (status === 'EXPIRED') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap bg-[#fef2f2] text-[#991b1b] border border-[#fecaca]">
        <Ban className="w-3.5 h-3.5 text-[#dc2626] shrink-0" aria-hidden="true" />
        <span>
          Sudah Kedaluwarsa
          {daysUntilExpired !== null ? ` (${Math.abs(daysUntilExpired)} hari lalu)` : ''}
        </span>
      </span>
    );
  }

  if (status === 'NEAR_EXPIRED') {
    const label =
      daysUntilExpired === 0
        ? 'Hari Ini'
        : daysUntilExpired !== null
          ? `Sisa ${daysUntilExpired} Hari`
          : '≤ 7 Hari';
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap bg-[#fffbeb] text-[#92400e] border border-[#fde68a]">
        <Clock className="w-3.5 h-3.5 text-[#d97706] shrink-0" aria-hidden="true" />
        <span>Hampir Kedaluwarsa ({label})</span>
      </span>
    );
  }

  if (status === 'NO_EXPIRY') {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-[#6a7282] whitespace-nowrap">
        <Minus className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>Tanpa tanggal kedaluwarsa</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0]">
      <CheckCircle2 className="w-3.5 h-3.5 text-[#0b7a55] shrink-0" aria-hidden="true" />
      <span>
        Masih Lama{daysUntilExpired !== null ? ` (${daysUntilExpired} hari)` : ''}
      </span>
    </span>
  );
}
