import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface SearchableSelectOption<T extends string | number = string> {
  value: T;
  label: string;
  unit?: string;
  sublabel?: string;
  searchText?: string;
}

interface SearchableSelectProps<T extends string | number> {
  id?: string;
  label?: string;
  options: SearchableSelectOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Accessible Select2-style searchable combobox tailored for shopkeepers & older users.
 * Supports instant text filtering, ArrowUp/ArrowDown/Enter/Escape keyboard navigation,
 * clear search button, click-outside dismissal, and generous >= 44px touch targets.
 */
export function SearchableSelect<T extends string | number>({
  id,
  label,
  options,
  value,
  onChange,
  placeholder = 'Pilih nama barang...',
  searchPlaceholder = 'Ketik untuk mencari barang...',
  emptyMessage = 'Barang tidak ditemukan',
  disabled = false,
  className = '',
}: SearchableSelectProps<T>) {
  const autoId = useId();
  const controlId = id ?? `searchable-select-${autoId}`;
  const listboxId = `${controlId}-listbox`;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const hay = `${opt.label} ${opt.unit ?? ''} ${opt.sublabel ?? ''} ${opt.searchText ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [options, query]);

  // Reset highlight index when filtering or opening
  useEffect(() => {
    if (!open) return;
    const selectedFilteredIdx = filteredOptions.findIndex((o) => o.value === value);
    setHighlightedIdx(selectedFilteredIdx >= 0 ? selectedFilteredIdx : 0);
  }, [open, query, filteredOptions, value]);

  // Focus search input when popover opens
  useEffect(() => {
    if (open) {
      const frame = requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [open]);

  // Close when clicking outside
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [open]);

  // Keep highlighted option visible while navigating with keyboard
  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.children[highlightedIdx] as HTMLElement | undefined;
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIdx, open]);

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    setQuery('');
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  };

  const commitOption = (opt: SearchableSelectOption<T>) => {
    onChange(opt.value);
    closeMenu(true);
  };

  const handleTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setOpen(true);
    }
  };

  const handleSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredOptions.length > 0) {
        setHighlightedIdx((prev) => (prev + 1) % filteredOptions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredOptions.length > 0) {
        setHighlightedIdx(
          (prev) => (prev - 1 + filteredOptions.length) % filteredOptions.length
        );
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredOptions[highlightedIdx];
      if (target) commitOption(target);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu(true);
    } else if (e.key === 'Tab') {
      closeMenu(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <label
          htmlFor={controlId}
          className="block text-sm font-medium text-[#030712] mb-2"
        >
          {label}
        </label>
      )}

      <button
        ref={triggerRef}
        id={controlId}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`w-full flex items-center justify-between gap-3 rounded-lg bg-white px-3.5 py-2.5 text-left text-[15px] min-h-[48px] border transition-colors ${
          open
            ? 'border-[#030712] ring-1 ring-[#030712]'
            : 'border-[#d9dadc] hover:border-[#99a1af]'
        } disabled:opacity-60 disabled:cursor-not-allowed`}
      >
        <span className="min-w-0 truncate">
          {selectedOption ? (
            <>
              <span className="font-medium text-[#030712]">{selectedOption.label}</span>
              {selectedOption.unit && (
                <span className="ml-1.5 text-[#6a7282] font-normal">
                  ({selectedOption.unit})
                </span>
              )}
            </>
          ) : (
            <span className="text-[#6a7282]">{placeholder}</span>
          )}
        </span>

        <ChevronDown
          className={`w-4 h-4 text-[#4a5565] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#030712]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 rounded-xl bg-white border border-[#d9dadc] shadow-[0_12px_28px_-8px_rgba(3,7,18,0.14)] overflow-hidden">
          {/* Search Bar Inside Popover */}
          <div className="p-2.5 border-b border-[#f2f2f3] bg-[#fafafa]">
            <div className="relative flex items-center">
              <Search
                className="w-4 h-4 text-[#6a7282] absolute left-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                aria-autocomplete="list"
                aria-controls={listboxId}
                className="w-full rounded-lg bg-white border border-[#d9dadc] focus:border-[#030712] pl-9 pr-9 py-2 text-[15px] text-[#030712] placeholder:text-[#6a7282] min-h-[44px] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Hapus kata pencarian"
                  className="absolute right-1.5 p-1.5 rounded-md text-[#6a7282] hover:text-[#030712] hover:bg-[#f2f2f3] min-h-[34px] min-w-[34px] flex items-center justify-center"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Options List */}
          <ul
            ref={listRef}
            id={listboxId}
            role="listbox"
            className="max-h-72 overflow-y-auto py-1 divide-y divide-[#f2f2f3]"
          >
            {filteredOptions.length === 0 ? (
              <li className="px-4 py-6 text-center text-sm text-[#6a7282]">
                {emptyMessage}
              </li>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIdx;
                return (
                  <li
                    key={String(opt.value)}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commitOption(opt);
                    }}
                    className={`flex items-center justify-between gap-3 px-4 py-3 min-h-[48px] cursor-pointer transition-colors ${
                      isHighlighted ? 'bg-[#f4f4f5]' : 'bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[15px] leading-snug text-[#030712] truncate">
                        <span className={isSelected ? 'font-semibold' : 'font-medium'}>
                          {opt.label}
                        </span>
                        {opt.unit && (
                          <span className="ml-1.5 text-[#6a7282] font-normal">
                            ({opt.unit})
                          </span>
                        )}
                      </p>
                      {opt.sublabel && (
                        <p className="text-xs text-[#6a7282] mt-0.5 truncate tabular-nums">
                          {opt.sublabel}
                        </p>
                      )}
                    </div>
                    {isSelected && (
                      <Check
                        className="w-4 h-4 text-[#030712] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
