import { Lock, LogIn, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function AuthGate({
  stepTitle,
  description,
}: {
  stepTitle: string;
  description: string;
}) {
  const { loginWithGoogle, signingIn, authError, clearAuthError } = useAuth();

  return (
    <article className="max-w-xl mx-auto py-8 sm:py-14">
      <div className="sheet-frame rounded-2xl">
        <div className="bg-white rounded-xl p-6 sm:p-10 space-y-6">
          <div className="w-12 h-12 rounded-xl bg-[#fafafa] border border-[#f2f2f3] text-[#030712] flex items-center justify-center">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>

          <header className="space-y-2.5">
            <p className="eyebrow-mono text-[#00a6f4]">CATATAN PRIBADI TOKO</p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#030712] leading-tight">
              Masuk dulu untuk membuka {stepTitle}
            </h1>
            <p className="text-[15px] sm:text-base text-[#364153] leading-relaxed">
              {description}
            </p>
          </header>

          {authError && (
            <div
              role="alert"
              className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-4 py-3 text-sm text-[#991b1b] flex items-start justify-between gap-3"
            >
              <span>{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                className="font-semibold underline shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          <div className="space-y-4">
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void loginWithGoogle()}
              className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-full bg-black hover:bg-[#1f2937] disabled:opacity-60 text-white text-[15px] font-semibold min-h-[48px] transition-colors"
            >
              <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{signingIn ? 'Menghubungkan akun Google...' : 'Masuk dengan Google'}</span>
            </button>

            <p className="flex items-start gap-2.5 text-[14px] text-[#4a5565] leading-relaxed pt-1">
              <ShieldCheck
                className="w-4 h-4 text-[#0b7a55] shrink-0 mt-1"
                aria-hidden="true"
              />
              <span>
                Catatan penjualan, perkiraan laku, dan daftar belanja toko Anda tersimpan rapi dan
                aman di akun masing-masing.
              </span>
            </p>
          </div>
        </div>
      </div>
    </article>
  );
}
