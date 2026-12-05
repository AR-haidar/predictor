import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function ProfileModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const { profile, updateProfile } = useAuth();
  const [name, setName] = useState('');
  const [umkmName, setUmkmName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && profile) {
      setName(profile.name);
      setUmkmName(profile.umkmName);
      setError(null);
    }
  }, [open, profile]);

  if (!open || !profile) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !umkmName.trim()) {
      setError('Nama pemilik dan nama warung/toko tidak boleh kosong.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateProfile({ name: name.trim(), umkmName: umkmName.trim() });
      onSaved('Profil warung / toko berhasil disimpan.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan profil.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030712]/45 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="sheet-frame rounded-2xl w-full max-w-md">
        <div className="bg-white rounded-xl p-6 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow-mono text-[#00a6f4] mb-1">IDENTITAS USAHA</p>
              <h2
                id="profile-modal-title"
                className="text-xl font-bold tracking-[-0.02em] text-[#030712]"
              >
                Profil Warung / Toko
              </h2>
              <p className="text-[14px] text-[#4a5565] mt-1">
                Nama toko ini akan otomatis tercetak di bagian atas file Excel dan PDF daftar
                belanja.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup jendela profil"
              className="p-2 rounded-lg text-[#4a5565] hover:bg-[#fafafa] hover:text-[#030712] min-h-[42px] min-w-[42px] flex items-center justify-center border border-transparent hover:border-[#f2f2f3]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="profile-email"
                className="block text-sm font-medium text-[#4a5565]"
              >
                Email Akun Google
              </label>
              <input
                id="profile-email"
                type="email"
                value={profile.email}
                disabled
                className="w-full rounded-lg border border-[#f2f2f3] bg-[#fafafa] px-3.5 py-2.5 text-[15px] text-[#6a7282] min-h-[46px]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="profile-name"
                className="block text-sm font-medium text-[#030712]"
              >
                Nama Pemilik / Pengelola
              </label>
              <input
                id="profile-name"
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-[#d9dadc] focus:border-[#030712] focus:outline-none bg-white px-3.5 py-2.5 text-[15px] text-[#030712] min-h-[46px]"
                placeholder="Contoh: Ibu Siti Rahayu"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="profile-umkm"
                className="block text-sm font-medium text-[#030712]"
              >
                Nama Warung / Toko
              </label>
              <input
                id="profile-umkm"
                type="text"
                required
                maxLength={120}
                value={umkmName}
                onChange={(e) => setUmkmName(e.target.value)}
                className="w-full rounded-lg border border-[#d9dadc] focus:border-[#030712] focus:outline-none bg-white px-3.5 py-2.5 text-[15px] text-[#030712] min-h-[46px]"
                placeholder="Contoh: Warung Berkah Harian"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="text-sm text-[#991b1b] bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 rounded-lg"
              >
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-full border border-[#d9dadc] text-[14px] font-medium text-[#030712] hover:border-[#030712] min-h-[44px]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-full bg-black hover:bg-[#1f2937] disabled:opacity-60 text-white text-[14px] font-semibold min-h-[44px]"
              >
                {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
