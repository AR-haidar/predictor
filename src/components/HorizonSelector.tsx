import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  MAX_HORIZON_DAYS,
  MIN_HORIZON_DAYS,
  type HorizonDays,
} from '../shared/types';

interface HorizonSelectorProps {
  value: HorizonDays;
  onChange: (days: HorizonDays) => void;
  disabled?: boolean;
  label?: string;
  variant?: 'default' | 'stacked' | 'compact';
}

const PRESETS: Array<{ value: number; title: string; sub: string; compactLabel: string }> = [
  { value: 7, title: '1 Minggu', sub: '7 Hari', compactLabel: '7 hr' },
  { value: 14, title: '2 Minggu', sub: '14 Hari', compactLabel: '14 hr' },
  { value: 30, title: '1 Bulan', sub: '30 Hari', compactLabel: '30 hr' },
];

/**
 * Reusable forecast horizon picker supporting quick presets (7/14/30 days)
 * plus a validated custom integer input (1–90 days).
 */
export function HorizonSelector({
  value,
  onChange,
  disabled = false,
  label,
  variant = 'default',
}: HorizonSelectorProps) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const [draft, setDraft] = useState<string>(String(value));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(String(value));
    setError(null);
  }, [value]);

  const validateAndCommit = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setError(`Isi angka ${MIN_HORIZON_DAYS}–${MAX_HORIZON_DAYS} hari.`);
      return;
    }
    if (!/^\d+$/.test(trimmed)) {
      setError(
        `Masukkan angka bulat antara ${MIN_HORIZON_DAYS} sampai maksimal ${MAX_HORIZON_DAYS} hari.`
      );
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isSafeInteger(parsed) || parsed < MIN_HORIZON_DAYS || parsed > MAX_HORIZON_DAYS) {
      setError(
        `Masukkan angka antara ${MIN_HORIZON_DAYS} sampai maksimal ${MAX_HORIZON_DAYS} hari.`
      );
      return;
    }
    setError(null);
    if (parsed !== value) {
      onChange(parsed);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    validateAndCommit(draft);
  };

  const handleDraftChange = (nextRaw: string) => {
    // Allow digits only while typing (max 3 chars so user can see error if >90)
    const cleaned = nextRaw.replace(/[^\d]/g, '').slice(0, 3);
    setDraft(cleaned);
    if (!cleaned) {
      setError(null);
      return;
    }
    const num = Number(cleaned);
    if (num < MIN_HORIZON_DAYS || num > MAX_HORIZON_DAYS) {
      setError(`Maksimal ${MAX_HORIZON_DAYS} hari (isi ${MIN_HORIZON_DAYS}–${MAX_HORIZON_DAYS}).`);
    } else {
      setError(null);
    }
  };

  const isCustomActive = !PRESETS.some((p) => p.value === value);
  const parsedDraft = /^\d+$/.test(draft) ? Number(draft) : NaN;
  const draftIsValid =
    Number.isInteger(parsedDraft) &&
    parsedDraft >= MIN_HORIZON_DAYS &&
    parsedDraft <= MAX_HORIZON_DAYS;
  const draftDiffers = draftIsValid && parsedDraft !== value;

  if (variant === 'compact') {
    return (
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {label && (
            <span className="text-[13px] font-medium text-[#6a7282] whitespace-nowrap">
              {label}
            </span>
          )}
          <div className="inline-flex p-1 bg-[#fafafa] rounded-full border border-[#d9dadc]">
            {PRESETS.map((opt) => {
              const active = value === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setError(null);
                    onChange(opt.value);
                  }}
                  className={`cursor-pointer px-3 py-1.5 rounded-full text-[13px] font-medium transition-colors min-h-[34px] whitespace-nowrap ${
                    active
                      ? 'bg-black text-white font-semibold'
                      : 'text-[#4a5565] hover:text-[#030712]'
                  }`}
                >
                  {opt.title}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="inline-flex items-center gap-1.5" noValidate>
            <label htmlFor={inputId} className="sr-only">
              Isi jumlah hari kustom (1 sampai {MAX_HORIZON_DAYS} hari)
            </label>
            <div
              className={`inline-flex items-center rounded-full border bg-white px-2.5 min-h-[42px] transition-colors ${
                error
                  ? 'border-[#dc2626]'
                  : isCustomActive
                    ? 'border-[#030712] ring-1 ring-[#030712]'
                    : 'border-[#d9dadc] focus-within:border-[#030712]'
              }`}
            >
              <input
                id={inputId}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={draft}
                disabled={disabled}
                aria-invalid={Boolean(error)}
                aria-describedby={hintId}
                onChange={(e) => handleDraftChange(e.target.value)}
                onBlur={() => {
                  if (draftIsValid && parsedDraft !== value) {
                    onChange(parsedDraft);
                  } else if (!draft.trim()) {
                    setDraft(String(value));
                    setError(null);
                  }
                }}
                placeholder="1–90"
                className="w-11 text-center text-[13px] font-mono font-semibold tabular-nums text-[#030712] bg-transparent focus:outline-none"
              />
              <span className="text-[12px] text-[#6a7282] pr-1 select-none">hari</span>
            </div>
            <button
              type="submit"
              disabled={disabled || !draftIsValid}
              className={`cursor-pointer px-3 py-1.5 rounded-full text-[12px] font-semibold min-h-[38px] transition-colors whitespace-nowrap ${
                draftDiffers
                  ? 'bg-black text-white hover:bg-[#1f2937]'
                  : 'border border-[#d9dadc] bg-white text-[#364153] hover:border-[#030712]'
              } disabled:opacity-50`}
            >
              Terapkan
            </button>
          </form>
        </div>

        <p
          id={hintId}
          role={error ? 'alert' : undefined}
          className={`text-[12px] lg:text-right ${
            error ? 'text-[#dc2626] font-medium' : 'text-[#6a7282]'
          }`}
        >
          {error ?? `Bisa isi bebas ${MIN_HORIZON_DAYS}–${MAX_HORIZON_DAYS} hari (maksimal ${MAX_HORIZON_DAYS} hari).`}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {label && (
        <span className="block text-sm font-medium text-[#030712]">{label}</span>
      )}

      <div
        className={
          variant === 'stacked'
            ? 'space-y-2'
            : 'flex flex-col sm:flex-row sm:items-stretch gap-2'
        }
      >
        {/* Quick Preset Buttons */}
        <div className="grid grid-cols-3 gap-1.5 flex-1">
          {PRESETS.map((opt) => {
            const isActive = value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setError(null);
                  onChange(opt.value);
                }}
                className={`cursor-pointer rounded-lg px-2 py-2 min-h-[48px] text-center transition-colors border whitespace-nowrap ${
                  isActive
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-[#030712] border-[#d9dadc] hover:border-[#030712]'
                }`}
              >
                <span className="block text-[13px] font-semibold leading-tight">
                  {opt.title}
                </span>
                <span
                  className={`block text-[11px] font-mono tabular-nums mt-0.5 ${
                    isActive ? 'text-[#d9dadc]' : 'text-[#6a7282]'
                  }`}
                >
                  ({opt.sub})
                </span>
              </button>
            );
          })}
        </div>

        {/* Custom Day Input */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className={`flex items-stretch gap-1.5 ${
            variant === 'stacked' ? 'w-full' : 'sm:w-[196px] shrink-0'
          }`}
        >
          <label htmlFor={inputId} className="sr-only">
            Jumlah hari kustom ({MIN_HORIZON_DAYS} sampai {MAX_HORIZON_DAYS} hari)
          </label>
          <div
            className={`flex items-center flex-1 rounded-lg border bg-white px-2.5 min-h-[48px] transition-colors ${
              error
                ? 'border-[#dc2626] ring-1 ring-[#dc2626]'
                : isCustomActive
                  ? 'border-[#030712] ring-1 ring-[#030712]'
                  : 'border-[#d9dadc] focus-within:border-[#030712]'
            }`}
          >
            <input
              id={inputId}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={draft}
              disabled={disabled}
              aria-invalid={Boolean(error)}
              aria-describedby={hintId}
              onChange={(e) => handleDraftChange(e.target.value)}
              onBlur={() => {
                if (draftIsValid && parsedDraft !== value) {
                  onChange(parsedDraft);
                } else if (!draft.trim()) {
                  setDraft(String(value));
                  setError(null);
                }
              }}
              placeholder="1–90"
              className="w-full min-w-[44px] text-center text-[15px] font-mono font-semibold tabular-nums text-[#030712] bg-transparent focus:outline-none"
            />
            <span className="text-[12px] text-[#6a7282] ml-1 shrink-0 select-none">
              hari
            </span>
          </div>
          <button
            type="submit"
            disabled={disabled || !draftIsValid}
            className={`cursor-pointer px-3 rounded-lg text-[13px] font-semibold min-h-[48px] transition-colors shrink-0 whitespace-nowrap ${
              draftDiffers
                ? 'bg-black text-white hover:bg-[#1f2937]'
                : 'border border-[#d9dadc] bg-[#fafafa] text-[#030712] hover:border-[#030712]'
            } disabled:opacity-50`}
          >
            Terapkan
          </button>
        </form>
      </div>

      <p
        id={hintId}
        role={error ? 'alert' : undefined}
        className={`text-[12px] leading-snug ${
          error ? 'text-[#dc2626] font-medium' : 'text-[#6a7282]'
        }`}
      >
        {error ??
          `Atau ketik jumlah hari sendiri (${MIN_HORIZON_DAYS}–${MAX_HORIZON_DAYS} hari · Maksimal ${MAX_HORIZON_DAYS} hari).`}
      </p>
    </div>
  );
}
