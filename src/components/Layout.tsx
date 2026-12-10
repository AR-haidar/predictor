import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  LogIn,
  LogOut,
  Menu,
  Store,
  User,
  X,
} from 'lucide-react';
import type { PageKey } from '../shared/types';
import { useAuth } from '../context/AuthContext';

export interface NavItem {
  key: PageKey;
  label: string;
  shortLabel: string;
  step?: number;
  protected: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  {
    key: 'beranda',
    label: 'Beranda',
    shortLabel: 'Beranda',
    protected: false,
  },
  {
    key: 'input',
    label: '1. Input Data',
    shortLabel: 'Input Data',
    step: 1,
    protected: true,
  },
  {
    key: 'prediksi',
    label: '2. Perkiraan Laku',
    shortLabel: 'Perkiraan Laku',
    step: 2,
    protected: true,
  },
  {
    key: 'stok',
    label: '3. Atur Stok',
    shortLabel: 'Atur Stok',
    step: 3,
    protected: true,
  },
  {
    key: 'rekapitulasi',
    label: '4. Daftar Belanja',
    shortLabel: 'Daftar Belanja',
    step: 4,
    protected: true,
  },
  {
    key: 'tentang',
    label: 'Tentang',
    shortLabel: 'Tentang',
    protected: false,
  },
];

const STEP_ITEMS = NAV_ITEMS.filter((item) => typeof item.step === 'number');

interface LayoutProps {
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
  onOpenWorkflow: () => void;
  hasActiveDataset: boolean;
  activeDatasetName?: string | null;
  onOpenProfileModal: () => void;
  children: ReactNode;
}

export function Layout({
  activePage,
  onNavigate,
  onOpenWorkflow,
  hasActiveDataset,
  activeDatasetName,
  onOpenProfileModal,
  children,
}: LayoutProps) {
  const { firebaseUser, profile, signingIn, loginWithGoogle, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const accountTriggerRef = useRef<HTMLButtonElement | null>(null);
  const profileItemRef = useRef<HTMLButtonElement | null>(null);
  const logoutItemRef = useRef<HTMLButtonElement | null>(null);

  const currentNav = NAV_ITEMS.find((i) => i.key === activePage) ?? NAV_ITEMS[0];
  const isWorkflowStep = typeof currentNav.step === 'number';

  const handleNavClick = (key: PageKey) => {
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    onNavigate(key);
  };

  const handleWorkflowClick = () => {
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    onOpenWorkflow();
  };

  // Close account dropdown on outside click or Escape
  useEffect(() => {
    if (!accountMenuOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (accountMenuRef.current && target && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
    };

    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setAccountMenuOpen(false);
        requestAnimationFrame(() => accountTriggerRef.current?.focus());
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  const handleAccountTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      if (!accountMenuOpen && e.key === 'ArrowDown') {
        e.preventDefault();
        setAccountMenuOpen(true);
        requestAnimationFrame(() => profileItemRef.current?.focus());
      }
    }
  };

  const handleMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (document.activeElement === profileItemRef.current) {
        logoutItemRef.current?.focus();
      } else {
        profileItemRef.current?.focus();
      }
    } else if (e.key === 'Tab') {
      setAccountMenuOpen(false);
    }
  };

  const displayStoreName =
    profile?.umkmName || firebaseUser?.displayName || 'Toko Saya';
  const displayOwnerName =
    profile?.name || firebaseUser?.displayName || 'Pemilik Usaha';
  const displayEmail = profile?.email || firebaseUser?.email || '';

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#030712]">
      {/* Accessible Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-full focus:bg-black focus:text-white focus:font-semibold"
      >
        Lewati ke isi halaman
      </a>

      {/* Sticky Top Navbar — Clean 3-Zone Contract */}
      <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#f2f2f3]">
        <div className="max-w-[1480px] mx-auto flex">
          <div
            className="hidden 2xl:block w-5 shrink-0 gutter-hatch border-r border-[#f2f2f3]"
            aria-hidden="true"
          />
          <div className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
            {/* Zone 1: Brand Wordmark */}
            <button
              type="button"
              onClick={() => handleNavClick('beranda')}
              className="cursor-pointer flex items-center gap-2.5 text-left shrink-0 whitespace-nowrap rounded-lg py-1 pr-1 hover:opacity-80 transition-opacity"
              aria-label="Ke Beranda Predictor"
            >
              <img
                src="/assets/predictor-logo.svg"
                alt="Logo Predictor"
                width={30}
                height={30}
                className="w-[30px] h-[30px] shrink-0"
              />
              <span className="text-[18px] font-bold tracking-[-0.03em] text-[#030712]">
                Predictor
              </span>
              {/* <span className="hidden sm:inline font-mono text-[11px] font-medium text-[#6a7282] bg-[#fafafa] border border-[#f2f2f3] rounded-md px-1.5 py-0.5 tabular-nums">
                v1.0.0
              </span> */}
            </button>

            {/* Zone 2: Desktop Unified 3-Link Primary Navigation */}
            <nav
              aria-label="Navigasi Utama"
              className="hidden md:flex items-center gap-1 min-w-0"
            >
              <button
                type="button"
                onClick={() => handleNavClick('beranda')}
                aria-current={activePage === 'beranda' ? 'page' : undefined}
                className={`cursor-pointer relative inline-flex items-center px-3.5 py-2 rounded-lg text-[14px] whitespace-nowrap shrink-0 transition-colors min-h-[42px] ${
                  activePage === 'beranda'
                    ? 'font-semibold text-[#030712] bg-[#fafafa]'
                    : 'font-medium text-[#4a5565] hover:text-[#030712] hover:bg-[#fafafa]'
                }`}
              >
                <span>Beranda</span>
                {activePage === 'beranda' && (
                  <span
                    aria-hidden="true"
                    className="absolute left-3.5 right-3.5 -bottom-[11px] h-[2px] bg-[#030712] rounded-full"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={handleWorkflowClick}
                aria-current={isWorkflowStep ? 'page' : undefined}
                className={`cursor-pointer relative inline-flex items-center px-3.5 py-2 rounded-lg text-[14px] whitespace-nowrap shrink-0 transition-colors min-h-[42px] ${
                  isWorkflowStep
                    ? 'font-semibold text-[#030712] bg-[#fafafa]'
                    : 'font-medium text-[#4a5565] hover:text-[#030712] hover:bg-[#fafafa]'
                }`}
              >
                <span>Kelola Stok</span>
                {isWorkflowStep && (
                  <span
                    aria-hidden="true"
                    className="absolute left-3.5 right-3.5 -bottom-[11px] h-[2px] bg-[#030712] rounded-full"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleNavClick('tentang')}
                aria-current={activePage === 'tentang' ? 'page' : undefined}
                className={`cursor-pointer relative inline-flex items-center px-3.5 py-2 rounded-lg text-[14px] whitespace-nowrap shrink-0 transition-colors min-h-[42px] ${
                  activePage === 'tentang'
                    ? 'font-semibold text-[#030712] bg-[#fafafa]'
                    : 'font-medium text-[#4a5565] hover:text-[#030712] hover:bg-[#fafafa]'
                }`}
              >
                <span>Tentang</span>
                {activePage === 'tentang' && (
                  <span
                    aria-hidden="true"
                    className="absolute left-3.5 right-3.5 -bottom-[11px] h-[2px] bg-[#030712] rounded-full"
                  />
                )}
              </button>
            </nav>

            {/* Zone 3: Account Icon Dropdown + Mobile Menu Toggle */}
            <div className="flex items-center gap-2 shrink-0">
              {firebaseUser ? (
                <div ref={accountMenuRef} className="relative">
                  <button
                    ref={accountTriggerRef}
                    type="button"
                    onClick={() => setAccountMenuOpen((prev) => !prev)}
                    onKeyDown={handleAccountTriggerKeyDown}
                    aria-haspopup="menu"
                    aria-expanded={accountMenuOpen}
                    aria-label="Menu akun"
                    title="Menu akun"
                    className={`cursor-pointer inline-flex items-center justify-center w-10 h-10 sm:w-[42px] sm:h-[42px] rounded-full border transition-colors ${
                      accountMenuOpen
                        ? 'bg-[#030712] text-white border-[#030712]'
                        : 'bg-white text-[#030712] border-[#d9dadc] hover:border-[#030712] hover:bg-[#fafafa]'
                    }`}
                  >
                    <User className="w-[18px] h-[18px]" aria-hidden="true" />
                  </button>

                  {accountMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Menu profil dan keluar"
                      onKeyDown={handleMenuKeyDown}
                      className="absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-[#d9dadc] shadow-[0_14px_32px_-10px_rgba(3,7,18,0.16)] overflow-hidden z-50"
                    >
                      {/* Compact Profile Summary */}
                      <div className="px-4 py-3.5 bg-[#fafafa] border-b border-[#f2f2f3] space-y-0.5">
                        <p className="text-[14px] font-semibold text-[#030712] truncate">
                          {displayStoreName}
                        </p>
                        <p className="text-[13px] text-[#364153] truncate">
                          {displayOwnerName}
                        </p>
                        {displayEmail && (
                          <p className="text-[12px] text-[#6a7282] truncate">
                            {displayEmail}
                          </p>
                        )}
                      </div>

                      {/* Dropdown Actions */}
                      <div className="p-1.5 space-y-0.5">
                        <button
                          ref={profileItemRef}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            onOpenProfileModal();
                          }}
                          className="cursor-pointer w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[14px] font-medium text-[#030712] hover:bg-[#fafafa] focus:bg-[#fafafa] focus:outline-none text-left min-h-[42px] transition-colors"
                        >
                          <Store
                            className="w-4 h-4 text-[#0b7a55] shrink-0"
                            aria-hidden="true"
                          />
                          <span>Ubah Profil Toko</span>
                        </button>

                        <button
                          ref={logoutItemRef}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            void logout();
                          }}
                          className="cursor-pointer w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[14px] font-medium text-[#991b1b] hover:bg-[#fef2f2] focus:bg-[#fef2f2] focus:outline-none text-left min-h-[42px] transition-colors"
                        >
                          <LogOut
                            className="w-4 h-4 text-[#dc2626] shrink-0"
                            aria-hidden="true"
                          />
                          <span>Keluar</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void loginWithGoogle()}
                  className="cursor-pointer hidden md:inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-semibold bg-black hover:bg-[#1f2937] disabled:opacity-60 text-white transition-colors min-h-[42px] whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{signingIn ? 'Memproses...' : 'Masuk Google'}</span>
                </button>
              )}

              {/* Mobile Menu Toggle */}
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  setMobileMenuOpen((v) => !v);
                }}
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-nav-drawer"
                aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
                className="cursor-pointer md:hidden inline-flex items-center justify-center rounded-lg border border-[#d9dadc] p-2.5 text-[#030712] hover:bg-[#fafafa] min-h-[42px] min-w-[42px] transition-colors"
              >
                {mobileMenuOpen ? (
                  <X className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Menu className="w-5 h-5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
          <div
            className="hidden 2xl:block w-5 shrink-0 gutter-hatch border-l border-[#f2f2f3]"
            aria-hidden="true"
          />
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            id="mobile-nav-drawer"
            className="md:hidden bg-white border-t border-[#f2f2f3] px-4 pt-3 pb-5 space-y-2"
          >
            <nav aria-label="Navigasi Utama Mobile" className="space-y-1">
              <button
                type="button"
                onClick={() => handleNavClick('beranda')}
                aria-current={activePage === 'beranda' ? 'page' : undefined}
                className={`cursor-pointer w-full flex items-center px-4 py-3 rounded-xl text-[15px] min-h-[48px] text-left transition-colors ${
                  activePage === 'beranda'
                    ? 'bg-[#030712] text-white font-semibold'
                    : 'text-[#364153] hover:bg-[#fafafa] font-medium'
                }`}
              >
                Beranda
              </button>

              <button
                type="button"
                onClick={handleWorkflowClick}
                aria-current={isWorkflowStep ? 'page' : undefined}
                className={`cursor-pointer w-full flex items-center justify-between px-4 py-3 rounded-xl text-[15px] min-h-[48px] text-left transition-colors ${
                  isWorkflowStep
                    ? 'bg-[#030712] text-white font-semibold'
                    : 'text-[#364153] hover:bg-[#fafafa] font-medium'
                }`}
              >
                <span>Kelola Stok</span>
                <span
                  className={`text-xs font-mono ${
                    isWorkflowStep ? 'text-[#74d4ff]' : 'text-[#6a7282]'
                  }`}
                >
                  4 langkah
                </span>
              </button>

              <div className="pl-3 space-y-0.5 py-1">
                {STEP_ITEMS.map((stepItem) => {
                  const isActive = stepItem.key === activePage;
                  return (
                    <button
                      key={stepItem.key}
                      type="button"
                      onClick={() => handleNavClick(stepItem.key)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`cursor-pointer w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-[14px] min-h-[44px] text-left transition-colors ${
                        isActive
                          ? 'bg-[#fafafa] text-[#030712] font-semibold border border-[#d9dadc]'
                          : 'text-[#4a5565] hover:bg-[#fafafa]'
                      }`}
                    >
                      <span className="font-mono text-xs text-[#6a7282] tabular-nums w-5">
                        0{stepItem.step}
                      </span>
                      <span>{stepItem.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => handleNavClick('tentang')}
                aria-current={activePage === 'tentang' ? 'page' : undefined}
                className={`cursor-pointer w-full flex items-center px-4 py-3 rounded-xl text-[15px] min-h-[48px] text-left transition-colors ${
                  activePage === 'tentang'
                    ? 'bg-[#030712] text-white font-semibold'
                    : 'text-[#364153] hover:bg-[#fafafa] font-medium'
                }`}
              >
                Tentang
              </button>
            </nav>

            {!firebaseUser && (
              <div className="pt-3 mt-3 border-t border-[#f2f2f3]">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void loginWithGoogle();
                  }}
                  className="cursor-pointer w-full flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-black hover:bg-[#1f2937] text-white text-[15px] font-semibold min-h-[48px]"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>{signingIn ? 'Memproses...' : 'Masuk dengan Google'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Outer Wider Desktop Drafting Sheet Wrapper */}
      <div className="flex-1 w-full max-w-[1480px] mx-auto flex">
        {/* Left Slim Diagonal Gutter Hatch (Ultra-wide only) */}
        <div
          className="no-print hidden 2xl:block w-5 shrink-0 gutter-hatch border-r border-[#f2f2f3]"
          aria-hidden="true"
        />

        {/* Wide Main Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* 4-Step Progress Bar for Workflow Pages (no breadcrumb) */}
          {isWorkflowStep && firebaseUser && (
            <div className="no-print bg-[#fafafa] border-b border-[#f2f2f3]">
              <div className="px-4 sm:px-6 lg:px-8 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
                <nav aria-label="Urutan Langkah Kelola Stok" className="overflow-x-auto">
                  <ol className="flex items-center gap-2 sm:gap-2.5 min-w-max">
                    {STEP_ITEMS.map((stepItem, idx) => {
                      const isCurrent = stepItem.key === activePage;
                      const isPast =
                        currentNav.step !== undefined &&
                        stepItem.step !== undefined &&
                        stepItem.step < currentNav.step;

                      return (
                        <li key={stepItem.key} className="flex items-center gap-2 sm:gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleNavClick(stepItem.key)}
                            aria-current={isCurrent ? 'step' : undefined}
                            className={`cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-[13px] transition-colors whitespace-nowrap min-h-[38px] ${
                              isCurrent
                                ? 'bg-black text-white font-semibold'
                                : isPast || hasActiveDataset
                                  ? 'bg-white text-[#030712] font-medium border border-[#d9dadc] hover:border-[#030712]'
                                  : 'text-[#6a7282] font-medium hover:text-[#030712]'
                            }`}
                          >
                            <span
                              className={`font-mono text-[11px] font-semibold tabular-nums ${
                                isCurrent
                                  ? 'text-[#74d4ff]'
                                  : isPast
                                    ? 'text-[#0b7a55]'
                                    : 'text-[#99a1af]'
                              }`}
                            >
                              0{stepItem.step}
                            </span>
                            <span>{stepItem.shortLabel}</span>
                          </button>
                          {idx < STEP_ITEMS.length - 1 && (
                            <span
                              className="w-4 sm:w-6 h-px bg-[#d9dadc] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </nav>

                {hasActiveDataset && activeDatasetName && (
                  <p className="text-[13px] text-[#6a7282] truncate max-w-full lg:max-w-xs shrink-0">
                    Catatan aktif:{' '}
                    <span className="font-medium text-[#030712]">{activeDatasetName}</span>
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Main Semantic Content */}
          <main id="main-content" className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-7 sm:py-10">
            {children}
          </main>

          {/* Clean Hairline-Ruled Footer (Preserves user's manual simplified layout) */}
          {/* <footer className="no-print bg-white border-t border-[#f2f2f3] mt-auto">
            <div className="px-4 sm:px-6 lg:px-8 py-10">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
                <div className="md:col-span-5 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <img
                      src="/assets/predictor-logo.svg"
                      alt=""
                      aria-hidden="true"
                      width={24}
                      height={24}
                      className="w-6 h-6"
                    />
                    <span className="text-[16px] font-bold tracking-[-0.02em] text-[#030712]">
                      Predictor
                    </span>
                    <span className="font-mono text-xs text-[#6a7282]">· v1.0.0</span>
                  </div>
                  <p className="text-[14px] text-[#4a5565] leading-relaxed max-w-sm">
                    Alat bantu sederhana bagi pemilik warung, toko kelontong, dan grosir untuk
                    memperkirakan barang yang akan laku, mengecek tanggal kedaluwarsa, dan
                    menyiapkan daftar belanja.
                  </p>
                </div>

                <div className="md:col-span-4 space-y-3">
                  <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6a7282]">
                    Menu Halaman
                  </h2>
                  <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-[14px] text-[#364153]">
                    {NAV_ITEMS.map((item) => (
                      <li key={item.key}>
                        <button
                          type="button"
                          onClick={() => handleNavClick(item.key)}
                          className="cursor-pointer hover:text-[#030712] hover:underline underline-offset-4 text-left"
                        >
                          {item.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="md:col-span-3 space-y-2 text-[14px] text-[#4a5565]">
                  <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#6a7282]">
                    Dikembangkan Oleh
                  </h2>
                  <p className="font-semibold text-[#030712]">Mahabarata Team</p>
                  <p className="leading-relaxed text-[13px]">
                    Universitas Pendidikan Indonesia (UPI)
                  </p>
                </div>
              </div>
            </div>
          </footer> */}
        </div>

        {/* Right Slim Diagonal Gutter Hatch (Ultra-wide only) */}
        <div
          className="no-print hidden 2xl:block w-5 shrink-0 gutter-hatch border-l border-[#f2f2f3]"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
