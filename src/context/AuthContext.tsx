import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onIdTokenChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiFetch } from '../lib/api';
import type { UserProfile } from '../shared/types';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  referenceDate: string;
  authLoading: boolean;
  signingIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  getToken: (forceRefresh?: boolean) => Promise<string | null>;
  loginWithGoogle: () => Promise<boolean>;
  logout: () => Promise<void>;
  updateProfile: (data: { name: string; umkmName: string }) => Promise<UserProfile>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [referenceDate, setReferenceDate] = useState<string>(
    () => new Date().toISOString().slice(0, 10)
  );
  const [authLoading, setAuthLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Token held strictly in React ref memory (never localStorage)
  const tokenRef = useRef<string | null>(null);

  const syncProfile = useCallback(async (user: FirebaseUser) => {
    const idToken = await user.getIdToken();
    tokenRef.current = idToken;
    const res = await apiFetch<{ user: UserProfile; referenceDate: string }>('/api/me', {
      token: idToken,
    });
    setProfile(res.user);
    if (res.referenceDate) setReferenceDate(res.referenceDate);
  }, []);

  useEffect(() => {
    const unsub = onIdTokenChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        tokenRef.current = null;
        setProfile(null);
        setAuthLoading(false);
        return;
      }

      try {
        await syncProfile(user);
        setAuthError(null);
      } catch (err) {
        console.error('Failed to sync user profile:', err);
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Gagal memuat profil akun UMKM dari server.'
        );
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsub();
  }, [syncProfile]);

  const getToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    const current = auth.currentUser;
    if (!current) {
      tokenRef.current = null;
      return null;
    }
    const fresh = await current.getIdToken(forceRefresh);
    tokenRef.current = fresh;
    return fresh;
  }, []);

  const loginWithGoogle = useCallback(async (): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      await syncProfile(cred.user);
      return true;
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Jendela masuk Google ditutup sebelum proses selesai.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Browser memblokir jendela masuk Google. Mohon izinkan pop-up untuk situs ini lalu coba lagi.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'Domain pratinjau belum terdaftar untuk autentikasi. Coba muat ulang halaman.'
        );
      } else {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Gagal masuk dengan akun Google. Silakan coba lagi.'
        );
      }
      return false;
    } finally {
      setSigningIn(false);
    }
  }, [syncProfile]);

  const logout = useCallback(async () => {
    await signOut(auth);
    tokenRef.current = null;
    setProfile(null);
    setAuthError(null);
  }, []);

  const updateProfile = useCallback(
    async (data: { name: string; umkmName: string }) => {
      const token = await getToken();
      if (!token) throw new Error('Sesi masuk tidak ditemukan.');
      const res = await apiFetch<{ user: UserProfile }>('/api/me', {
        method: 'PATCH',
        token,
        body: data,
      });
      setProfile(res.user);
      return res.user;
    },
    [getToken]
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        referenceDate,
        authLoading,
        signingIn,
        authError,
        clearAuthError: () => setAuthError(null),
        getToken,
        loginWithGoogle,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
