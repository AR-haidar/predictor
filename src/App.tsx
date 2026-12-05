/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import type {
  DatasetDetailResponse,
  DatasetSummary,
  ForecastResult,
  HorizonDays,
  PageKey,
  ServiceLevelValue,
} from './shared/types';
import { AuthProvider, useAuth } from './context/AuthContext';
import { apiFetch } from './lib/api';
import { Layout } from './components/Layout';
import { AuthGate } from './components/AuthGate';
import { ProfileModal } from './components/ProfileModal';
import { BerandaPage } from './pages/BerandaPage';
import { InputDatasetPage } from './pages/InputDatasetPage';
import { PrediksiPage } from './pages/PrediksiPage';
import { PerencanaanStokPage } from './pages/PerencanaanStokPage';
import { RekapitulasiPage } from './pages/RekapitulasiPage';
import { TentangPage } from './pages/TentangPage';

const VALID_PAGES: PageKey[] = [
  'beranda',
  'input',
  'prediksi',
  'stok',
  'rekapitulasi',
  'tentang',
];

const PAGE_META: Record<PageKey, { title: string; description: string }> = {
  beranda: {
    title: 'Beranda — Predictor | Perkiraan Laku & Atur Stok UMKM',
    description:
      'Aplikasi sederhana untuk membantu pemilik warung, toko kelontong, dan grosir memperkirakan barang laku, mengecek tanggal kedaluwarsa, dan menyiapkan daftar belanja.',
  },
  input: {
    title: '1. Input Data — Predictor | Perkiraan Laku & Atur Stok UMKM',
    description:
      'Unggah catatan penjualan harian (.xlsx/.csv), unduh contoh format, atau coba data sampel toko makanan dan minuman harian.',
  },
  prediksi: {
    title: '2. Perkiraan Laku — Predictor | Perkiraan Laku & Atur Stok UMKM',
    description:
      'Lihat perkiraan jumlah barang yang akan laku untuk 1 minggu, 2 minggu, atau 1 bulan ke depan dengan bahasa yang mudah dipahami.',
  },
  stok: {
    title: '3. Atur Stok — Predictor | Perkiraan Laku & Atur Stok UMKM',
    description:
      'Hitung stok cadangan, batas minimum stok, jumlah yang harus dibeli sekarang, dan pantau barang yang hampir kedaluwarsa (≤ 7 hari).',
  },
  rekapitulasi: {
    title: '4. Daftar Belanja — Predictor | Perkiraan Laku & Atur Stok UMKM',
    description:
      'Ringkasan daftar belanja semua barang diurutkan dari yang paling mendesak, lengkap dengan ekspor Excel (.xlsx) dan Cetak/PDF.',
  },
  tentang: {
    title: 'Tentang — Predictor | Mahabarata Team · Prodi RPL UPI',
    description:
      'Profil Mahabarata Team (Program Studi Rekayasa Perangkat Lunak, Universitas Pendidikan Indonesia), panduan pemilik toko, dan dokumentasi rumus statistik.',
  },
};

function readHashPage(): PageKey {
  const cleaned = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  return VALID_PAGES.includes(cleaned as PageKey) ? (cleaned as PageKey) : 'beranda';
}

function PredictorAppShell() {
  const { firebaseUser, authLoading, loginWithGoogle, getToken } = useAuth();

  const [activePage, setActivePage] = useState<PageKey>(() => readHashPage());
  const [lastWorkflowPage, setLastWorkflowPage] = useState<
    Exclude<PageKey, 'beranda' | 'tentang'>
  >(() => {
    const initial = readHashPage();
    return initial === 'beranda' || initial === 'tentang' ? 'input' : initial;
  });
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [activeDetail, setActiveDetail] = useState<DatasetDetailResponse | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [horizonDays, setHorizonDays] = useState<HorizonDays>(14);

  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4400);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Sync browser hash navigation
  useEffect(() => {
    const onHashChange = () => {
      setActivePage(readHashPage());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Sync dynamic document <title> & <meta name="description">
  useEffect(() => {
    const meta = PAGE_META[activePage];
    document.title = meta.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', meta.description);
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', meta.title);
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', meta.description);
  }, [activePage]);

  const navigate = useCallback((page: PageKey) => {
    setActivePage(page);
    if (page !== 'beranda' && page !== 'tentang') {
      setLastWorkflowPage(page);
    }
    const targetHash = `#/${page}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenWorkflow = useCallback(() => {
    navigate(activeDetail ? lastWorkflowPage : 'input');
  }, [activeDetail, lastWorkflowPage, navigate]);

  const loadDatasetDetail = useCallback(
    async (datasetId: number) => {
      setLoadingDetail(true);
      try {
        const token = await getToken();
        if (!token) return;
        const detail = await apiFetch<DatasetDetailResponse>(
          `/api/datasets/${datasetId}`,
          { token }
        );
        setActiveDetail(detail);
        setSelectedProductId((prev) => {
          if (prev && detail.products.some((p) => p.id === prev)) return prev;
          return detail.products[0]?.id ?? null;
        });
      } catch (err) {
        console.error('Failed to load dataset detail:', err);
      } finally {
        setLoadingDetail(false);
      }
    },
    [getToken]
  );

  // Load user datasets whenever authentication completes
  useEffect(() => {
    if (!firebaseUser) {
      setDatasets([]);
      setActiveDetail(null);
      setSelectedProductId(null);
      return;
    }

    let cancelled = false;
    const fetchInitial = async () => {
      setLoadingList(true);
      try {
        const token = await getToken();
        if (!token || cancelled) return;
        const res = await apiFetch<{ datasets: DatasetSummary[] }>('/api/datasets', {
          token,
        });
        if (cancelled) return;
        setDatasets(res.datasets);
        if (res.datasets.length > 0) {
          await loadDatasetDetail(res.datasets[0].id);
        } else {
          setActiveDetail(null);
          setSelectedProductId(null);
        }
      } catch (err) {
        console.error('Failed to load datasets:', err);
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    };

    void fetchInitial();
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, getToken, loadDatasetDetail]);

  const handleStartAnalysis = async () => {
    if (firebaseUser) {
      navigate('input');
      return;
    }
    const ok = await loginWithGoogle();
    if (ok) {
      navigate('input');
      showToast('Berhasil masuk. Silakan unggah catatan penjualan atau pakai data sampel UMKM.');
    }
  };

  const handleDatasetLoaded = (detail: DatasetDetailResponse, message: string) => {
    setActiveDetail(detail);
    setSelectedProductId(detail.products[0]?.id ?? null);
    setDatasets((prev) => [
      detail.dataset,
      ...prev.filter((d) => d.id !== detail.dataset.id),
    ]);
    showToast(message);
  };

  const handleDatasetDeleted = async (id: number) => {
    const token = await getToken();
    if (!token) return;
    await apiFetch(`/api/datasets/${id}`, { method: 'DELETE', token });
    const remaining = datasets.filter((d) => d.id !== id);
    setDatasets(remaining);
    if (activeDetail?.dataset.id === id) {
      if (remaining.length > 0) {
        await loadDatasetDetail(remaining[0].id);
      } else {
        setActiveDetail(null);
        setSelectedProductId(null);
      }
    }
    showToast('Catatan penjualan berhasil dihapus.');
  };

  const handleForecastUpdated = (productId: number, forecast: ForecastResult) => {
    setActiveDetail((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        products: prev.products.map((p) =>
          p.id === productId ? { ...p, latestForecast: forecast } : p
        ),
      };
    });
  };

  const handleProductSettingsSaved = (
    productId: number,
    leadTimeDays: number,
    serviceLevel: ServiceLevelValue
  ) => {
    setActiveDetail((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        products: prev.products.map((p) =>
          p.id === productId ? { ...p, leadTimeDays, serviceLevel } : p
        ),
      };
    });
  };

  const renderPage = () => {
    if (activePage === 'beranda') {
      return (
        <BerandaPage
          onStartAnalysis={() => void handleStartAnalysis()}
          onNavigate={navigate}
        />
      );
    }

    if (activePage === 'tentang') {
      return <TentangPage />;
    }

    // Protected workflow pages 1–4
    if (authLoading) {
      return (
        <div className="sheet-frame rounded-2xl" aria-busy="true">
          <div className="bg-white rounded-xl p-8 space-y-4">
            <div className="h-7 w-56 rounded bg-[#f2f2f3]" />
            <div className="h-4 w-96 max-w-full rounded bg-[#f2f2f3]" />
            <div className="h-48 rounded-xl bg-[#fafafa]" />
          </div>
        </div>
      );
    }

    if (!firebaseUser) {
      const gateInfo: Record<
        Exclude<PageKey, 'beranda' | 'tentang'>,
        { title: string; desc: string }
      > = {
        input: {
          title: '1. Input Data',
          desc: 'Masuk dengan akun Google untuk mengunggah catatan penjualan (.xlsx/.csv) atau langsung mencoba data contoh toko harian Anda.',
        },
        prediksi: {
          title: '2. Perkiraan Laku',
          desc: 'Masuk dengan akun Google untuk melihat perkiraan barang yang bakal laku lengkap dengan grafik dan tabel harian yang mudah dibaca.',
        },
        stok: {
          title: '3. Atur Stok',
          desc: 'Masuk dengan akun Google untuk mengatur lama pengiriman supplier, menghitung stok cadangan, dan mengecek barang hampir kedaluwarsa.',
        },
        rekapitulasi: {
          title: '4. Daftar Belanja',
          desc: 'Masuk dengan akun Google untuk melihat daftar belanja urut dari yang paling mendesak serta menyimpan laporan Excel atau cetak PDF.',
        },
      };
      const info = gateInfo[activePage];
      return <AuthGate stepTitle={info.title} description={info.desc} />;
    }

    if (activePage === 'input') {
      return (
        <InputDatasetPage
          datasets={datasets}
          activeDetail={activeDetail}
          loadingList={loadingList}
          loadingDetail={loadingDetail}
          onSelectDataset={loadDatasetDetail}
          onDatasetLoaded={handleDatasetLoaded}
          onDatasetDeleted={handleDatasetDeleted}
          onNavigate={navigate}
        />
      );
    }

    if (activePage === 'prediksi') {
      return (
        <PrediksiPage
          activeDetail={activeDetail}
          selectedProductId={selectedProductId}
          onSelectProductId={setSelectedProductId}
          horizonDays={horizonDays}
          onChangeHorizon={setHorizonDays}
          onForecastUpdated={handleForecastUpdated}
          onNavigate={navigate}
          onNotify={showToast}
        />
      );
    }

    if (activePage === 'stok') {
      return (
        <PerencanaanStokPage
          activeDetail={activeDetail}
          selectedProductId={selectedProductId}
          onSelectProductId={setSelectedProductId}
          horizonDays={horizonDays}
          onChangeHorizon={setHorizonDays}
          onProductSettingsSaved={handleProductSettingsSaved}
          onNavigate={navigate}
          onNotify={showToast}
        />
      );
    }

    return (
      <RekapitulasiPage
        activeDetail={activeDetail}
        horizonDays={horizonDays}
        onChangeHorizon={setHorizonDays}
        onInspectProductStock={(productId) => {
          setSelectedProductId(productId);
          navigate('stok');
        }}
        onNavigate={navigate}
        onNotify={showToast}
      />
    );
  };

  return (
    <>
      <Layout
        activePage={activePage}
        onNavigate={navigate}
        onOpenWorkflow={handleOpenWorkflow}
        hasActiveDataset={Boolean(activeDetail)}
        activeDatasetName={activeDetail?.dataset.fileName ?? null}
        onOpenProfileModal={() => setProfileModalOpen(true)}
      >
        {renderPage()}
      </Layout>

      <ProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        onSaved={showToast}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-50 max-w-sm bg-[#030712] text-white rounded-2xl px-4 py-3.5 shadow-[0_12px_28px_-8px_rgba(3,7,18,0.35)] flex items-start gap-2.5 text-[14px]"
        >
          <CheckCircle2
            className="w-4 h-4 text-[#34d399] shrink-0 mt-1"
            aria-hidden="true"
          />
          <span className="leading-snug flex-1">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Tutup pemberitahuan"
            className="text-[#99a1af] hover:text-white shrink-0 p-0.5"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <PredictorAppShell />
    </AuthProvider>
  );
}
