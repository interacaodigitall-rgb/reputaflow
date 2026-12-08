import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Sidebar } from './components/common/Sidebar';
import { Header } from './components/common/Header';
import { BottomNav } from './components/common/BottomNav';
import { QrCodeModal } from './components/common/QrCodeModal';
import { PublicReviewPage } from './components/public/PublicReviewPage';
import { NfcRedirectPage } from './components/public/NfcRedirectPage';
import { LoginPage } from './components/common/LoginPage';
import { MerchantDashboard } from './components/merchant/MerchantDashboard';
import { MerchantCRM } from './components/merchant/MerchantCRM';
import { MerchantRecovery } from './components/merchant/MerchantRecovery';
import { MerchantReviews } from './components/merchant/MerchantReviews';
import { MerchantSettings } from './components/merchant/MerchantSettings';
import { TrialFrozenScreen, TrialPlansModal } from './components/merchant/TrialFrozenScreen';
import { SuperAdminDashboard } from './components/admin/SuperAdminDashboard';
import {
  Review,
  Feedback,
  Customer,
  RecoveryCase,
  Interaction,
  Plan,
  PlatformSettings,
  Business
} from './types';
import {
  subscribeReviews,
  subscribeFeedback,
  subscribeCustomers,
  subscribeRecoveryCases,
  subscribeInteractions,
  getPlans,
  getPlatformSettings,
  getBusinessByCustomDomain,
  getBusinessSubscriptionState,
  getFreshBusinessById
} from './lib/dbService';
import {
  extractReviewSlug,
  extractNfcPlateId,
  extractSlugFromUrl,
  getCustomDomainHostname
} from './lib/urlHelper';
import { findFastNfcPlate } from './lib/nfcService';
import { restoreDefaultDocumentMeta, applyBusinessDocumentMeta } from './lib/documentMeta';
import { ShieldAlert, Store, Plus, Globe, Clock } from 'lucide-react';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';
export const revalidate = 0;

function MainAppContent() {
  const {
    currentUser,
    selectedBusiness,
    setSelectedBusiness,
    updateBusinessInState,
    businesses,
    isSuperAdmin,
    signOut,
    loading: authLoading
  } = useAuth();

  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [showQrModal, setShowQrModal] = useState(false);
  const [showTrialPlansModal, setShowTrialPlansModal] = useState(false);
  const [nfcPlateIdFromUrl, setNfcPlateIdFromUrl] = useState<string | null>(() => extractNfcPlateId());
  const [reviewSlugFromUrl, setReviewSlugFromUrl] = useState<string | null>(() => extractReviewSlug());
  const [isCustomerViewMode, setIsCustomerViewMode] = useState<boolean>(() => Boolean(extractReviewSlug()));

  // Automatically show Super Admin tab when Super Admin has no businesses registered yet
  useEffect(() => {
    if (isSuperAdmin && businesses.length === 0) {
      setActiveTab('super_admin');
    }
  }, [isSuperAdmin, businesses.length]);

  // Restore default platform title & favicon whenever inside Admin / Merchant / Login views
  useEffect(() => {
    if (!isCustomerViewMode && !nfcPlateIdFromUrl) {
      restoreDefaultDocumentMeta();
    }
  }, [isCustomerViewMode, nfcPlateIdFromUrl]);

  // Business-specific data
  const [reviews, setReviews] = useState<Review[]>([]);
  const [feedbackList, setFeedbackList] = useState<Feedback[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [recoveryCases, setRecoveryCases] = useState<RecoveryCase[]>([]);
  const [interactions, setInteractions] = useState<Interaction[]>([]);

  // Super Admin global data
  const [allReviews, setAllReviews] = useState<Review[]>([]);
  const [allCustomers, setAllCustomers] = useState<Customer[]>([]);
  const [allRecoveryCases, setAllRecoveryCases] = useState<RecoveryCase[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);

  // Check URL parameters on mount and when history changes (?b=slug or /qr/:id or ?nfc=:id)
  useEffect(() => {
    const handleUrlChange = () => {
      // 1. Check NFC plate route - Always delegate to NfcRedirectPage to clear session & fetch fresh plate binding
      const nfcId = extractNfcPlateId();
      if (nfcId) {
        try {
          localStorage.removeItem('active_tenant_slug');
          localStorage.removeItem('current_establishment_id');
          sessionStorage.clear();
        } catch {}
        setNfcPlateIdFromUrl(nfcId);
        return;
      }

      // 2. Check public review slug exclusively from URL
      const bSlug = extractReviewSlug();
      if (bSlug) {
        try {
          localStorage.removeItem('active_tenant_slug');
          localStorage.removeItem('current_establishment_id');
        } catch {}
        setReviewSlugFromUrl(bSlug);
        setIsCustomerViewMode(true);
      }
    };

    handleUrlChange();
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);

    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, []);

  // Subscribe to Business-specific data
  useEffect(() => {
    if (!selectedBusiness) {
      setReviews([]);
      setFeedbackList([]);
      setCustomers([]);
      setRecoveryCases([]);
      setInteractions([]);
      return;
    }

    // Limpa imediatamente o estado ao trocar de estabelecimento para evitar herdar dados visuais
    setReviews([]);
    setFeedbackList([]);
    setCustomers([]);
    setRecoveryCases([]);
    setInteractions([]);

    const unReviews = subscribeReviews(selectedBusiness.id, setReviews);
    const unFeedback = subscribeFeedback(selectedBusiness.id, setFeedbackList);
    const unCustomers = subscribeCustomers(selectedBusiness.id, setCustomers);
    const unCases = subscribeRecoveryCases(selectedBusiness.id, setRecoveryCases);
    const unInteractions = subscribeInteractions(selectedBusiness.id, setInteractions);

    return () => {
      unReviews();
      unFeedback();
      unCustomers();
      unCases();
      unInteractions();
    };
  }, [selectedBusiness?.id]);

  // Subscribe to Global Data for Super Admin
  useEffect(() => {
    const unAllReviews = subscribeReviews(null, setAllReviews);
    const unAllCustomers = subscribeCustomers(null, setAllCustomers);
    const unAllCases = subscribeRecoveryCases(null, setAllRecoveryCases);

    async function loadPlansAndSettings() {
      try {
        const [p, s] = await Promise.all([getPlans(), getPlatformSettings()]);
        setPlans(p);
        setSettings(s);
      } catch (err) {
        console.error('Error loading global plans and settings:', err);
      }
    }
    loadPlansAndSettings();

    const handleLiveSync = () => {
      loadPlansAndSettings();
    };
    window.addEventListener('reputaflow_live_sync', handleLiveSync);

    return () => {
      unAllReviews();
      unAllCustomers();
      unAllCases();
      window.removeEventListener('reputaflow_live_sync', handleLiveSync);
    };
  }, []);

  // Safety guard: if not super admin, forbid activeTab from being super_admin
  useEffect(() => {
    if (activeTab === 'super_admin' && !isSuperAdmin) {
      setActiveTab('dashboard');
    }
  }, [activeTab, isSuperAdmin]);

  // Pending cases for badge
  const pendingCasesCount = recoveryCases.filter(
    (c) => c.status === 'novo' || c.status === 'em_contacto'
  ).length;

  // Handle impersonating a business from Super Admin
  const handleImpersonateBusiness = (biz: Business) => {
    setSelectedBusiness(biz);
    setActiveTab('dashboard');
  };

  // If in NFC plate redirect route (e.g. /qr/001 or ?nfc=001)
  if (nfcPlateIdFromUrl) {
    return (
      <NfcRedirectPage
        plateId={nfcPlateIdFromUrl}
        onPlateResolved={(slug) => {
          setNfcPlateIdFromUrl(null);
          setReviewSlugFromUrl(slug);
          setIsCustomerViewMode(true);
          if (window.history.replaceState) {
            try {
              window.history.replaceState(null, '', `/?b=${encodeURIComponent(slug)}`);
            } catch {
              // ignore history API restriction
            }
          }
        }}
      />
    );
  }

  // If in public review view (e.g., client scanned QR code or user clicked preview)
  if (isCustomerViewMode) {
    // PASSO 3: ISOLAMENTO MULTI-TENANT - Prioriza estritamente o slug ativo na URL
    const currentUrlSlug = extractReviewSlug() || reviewSlugFromUrl;
    const effectiveSlug = currentUrlSlug || selectedBusiness?.slug || '';
    return (
      <PublicReviewPage
        key={effectiveSlug}
        slug={effectiveSlug}
        businessOverride={!currentUrlSlug ? selectedBusiness : null}
        onBackToApp={() => {
          setIsCustomerViewMode(false);
          // remove query param if exists without reload
          if (window.history.pushState) {
            const newurl = window.location.protocol + "//" + window.location.host + window.location.pathname;
            window.history.pushState({ path: newurl }, '', newurl);
          }
        }}
      />
    );
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-[#4285F4] border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs font-semibold text-gray-500">A inicializar o GlowfyHub...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginPage />;
  }

  // Regra de congelamento automático para comerciantes (Super Admin nunca fica bloqueado)
  const merchantSubState =
    !isSuperAdmin && selectedBusiness
      ? getBusinessSubscriptionState(selectedBusiness)
      : null;

  const handleRefreshMerchantSubscription = async () => {
    if (!selectedBusiness) return;
    try {
      const fresh = await getFreshBusinessById(selectedBusiness.id);
      if (fresh) {
        updateBusinessInState(fresh);
      }
      const latestPlans = await getPlans();
      setPlans(latestPlans);
    } catch (err) {
      console.warn('[Refresh subscription notice]:', err);
    }
  };

  if (!isSuperAdmin && selectedBusiness && merchantSubState?.isFrozen) {
    return (
      <TrialFrozenScreen
        business={selectedBusiness}
        plans={plans}
        isExpiredTrial={merchantSubState.isExpiredTrial}
        onRefreshStatus={handleRefreshMerchantSubscription}
        onSignOut={signOut}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] w-full max-w-full overflow-x-hidden">
      {/* Desktop Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          if (tab === 'super_admin' && !isSuperAdmin) return;
          setActiveTab(tab);
        }}
        pendingCasesCount={pendingCasesCount}
        onOpenQrModal={() => setShowQrModal(true)}
        onOpenReviewPreview={() => setIsCustomerViewMode(true)}
      />

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 w-full max-w-full overflow-x-hidden pb-24 lg:pb-8">
        {/* Top Header */}
        <Header
          activeTab={activeTab}
          onSelectTab={(tab) => {
            if (tab === 'super_admin' && isSuperAdmin) {
              setActiveTab('super_admin');
            } else {
              setActiveTab(tab);
            }
          }}
          pendingCasesCount={pendingCasesCount}
          onOpenQrModal={() => setShowQrModal(true)}
          onOpenReviewPreview={() => setIsCustomerViewMode(true)}
          onNavigateToSuperAdmin={() => {
            if (isSuperAdmin) setActiveTab('super_admin');
          }}
        />

        {/* Slim Non-Sticky Trial Bar (ONLY for active 7-day trial merchants) */}
        {!isSuperAdmin && selectedBusiness && merchantSubState?.state === 'trial' && (
          <div className="bg-amber-50 border-b border-amber-200/80 px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs text-amber-900">
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" strokeWidth={1.75} />
              <span className="truncate font-medium tabular-nums">
                Teste grátis:{' '}
                <strong>
                  {merchantSubState.daysRemaining === 1
                    ? 'resta 1 dia'
                    : `restam ${merchantSubState.daysRemaining} dias`}
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowTrialPlansModal(true)}
              className="text-amber-950 font-semibold underline underline-offset-2 hover:text-amber-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ver planos
            </button>
          </div>
        )}

        {/* Impersonation Banner ONLY visible if Super Admin is inspecting a merchant */}
        {isSuperAdmin && activeTab !== 'super_admin' && selectedBusiness && (
          <div className="bg-[#4285F4]/10 border-b border-[#4285F4]/20 px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs text-[#174EA6]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-[#34A853] shrink-0"></span>
              <span className="truncate">
                Espaço: <strong>{selectedBusiness.name}</strong>
              </span>
              <span className="hidden sm:inline text-gray-400">·</span>
              <span className="hidden sm:inline text-gray-600">Ambiente de gestão do estabelecimento</span>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('super_admin')}
              className="text-[#1A73E8] hover:text-[#174EA6] font-bold flex items-center gap-1 hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              <ShieldAlert className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Super Admin</span>
            </button>
          </div>
        )}

        {/* Main Content Area */}
        <main className="px-4 py-4 sm:p-6 max-w-7xl w-full mx-auto flex-1 overflow-x-hidden">
          {activeTab === 'dashboard' && (
            selectedBusiness ? (
              <MerchantDashboard
                business={selectedBusiness}
                reviews={reviews}
                customers={customers}
                recoveryCases={recoveryCases}
                feedbackList={feedbackList}
                onNavigate={(tab) => setActiveTab(tab)}
                onOpenQrModal={() => setShowQrModal(true)}
                onOpenReviewPreview={() => setIsCustomerViewMode(true)}
              />
            ) : (
              <div className="flex flex-col items-center justify-center p-8 sm:p-12 text-center bg-white rounded-2xl border border-gray-200 shadow-sm max-w-xl mx-auto my-8">
                <div className="w-16 h-16 bg-[#4285F4]/10 text-[#4285F4] rounded-2xl flex items-center justify-center mb-4 border border-[#4285F4]/20 shadow-2xs">
                  <Store className="w-8 h-8" />
                </div>
                <h2 className="text-xl font-bold text-gray-900">Nenhum comércio ativo cadastrado</h2>
                <p className="text-xs sm:text-sm text-gray-500 mt-2 max-w-md leading-relaxed">
                  {isSuperAdmin
                    ? 'A sua plataforma está pronta. Clique no botão abaixo para ir ao Painel Super Admin e adicionar o primeiro comerciante.'
                    : 'A sua conta ainda não tem um estabelecimento vinculado. Contacte o administrador da plataforma.'}
                </p>
                {isSuperAdmin && (
                  <button
                    onClick={() => setActiveTab('super_admin')}
                    className="mt-6 py-2.5 px-6 bg-[#4285F4] hover:bg-[#3367D6] text-white font-semibold rounded-lg text-xs sm:text-sm shadow-sm hover:shadow-md transition flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Cadastrar Primeiro Comércio no Super Admin</span>
                  </button>
                )}
              </div>
            )
          )}

          {activeTab === 'crm' && selectedBusiness && (
            <MerchantCRM
              business={selectedBusiness}
              customers={customers}
              reviews={reviews}
              feedbackList={feedbackList}
              recoveryCases={recoveryCases}
              interactions={interactions}
            />
          )}

          {activeTab === 'recovery' && selectedBusiness && (
            <MerchantRecovery
              business={selectedBusiness}
              recoveryCases={recoveryCases}
            />
          )}

          {activeTab === 'reviews' && selectedBusiness && (
            <MerchantReviews
              business={selectedBusiness}
              reviews={reviews}
              feedbackList={feedbackList}
            />
          )}

          {activeTab === 'settings' && selectedBusiness && (
            <MerchantSettings
              business={selectedBusiness}
              onBusinessUpdated={(updated) => updateBusinessInState(updated)}
              onOpenReviewPreview={() => setIsCustomerViewMode(true)}
            />
          )}

          {activeTab === 'super_admin' && isSuperAdmin && (
            <SuperAdminDashboard
              businesses={businesses}
              allReviews={allReviews}
              allCustomers={allCustomers}
              allRecoveryCases={allRecoveryCases}
              plans={plans}
              settings={settings}
              onPlansUpdated={setPlans}
              onSettingsUpdated={setSettings}
              onImpersonateBusiness={handleImpersonateBusiness}
            />
          )}
        </main>
      </div>

      {/* Fixed Mobile Bottom Navigation */}
      <BottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        pendingCasesCount={pendingCasesCount}
      />

      {/* QR Code Modal */}
      {showQrModal && (
        <QrCodeModal
          business={selectedBusiness}
          onClose={() => setShowQrModal(false)}
          onOpenReviewPreview={() => {
            setShowQrModal(false);
            setIsCustomerViewMode(true);
          }}
        />
      )}

      {/* Modal de Planos durante o período de teste grátis */}
      {showTrialPlansModal && selectedBusiness && merchantSubState?.state === 'trial' && (
        <TrialPlansModal
          business={selectedBusiness}
          plans={plans}
          daysRemaining={merchantSubState.daysRemaining}
          onClose={() => setShowTrialPlansModal(false)}
        />
      )}
    </div>
  );
}

function CustomDomainReviewView({ hostname }: { hostname: string }) {
  const [business, setBusiness] = useState<Business | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const resolveDomain = async () => {
      setLoading(true);
      try {
        const found = await getBusinessByCustomDomain(hostname);
        if (isMounted) {
          setBusiness(found);
          if (found) {
            applyBusinessDocumentMeta(found, { isCustomDomain: true });
          }
        }
      } catch (err) {
        console.warn('[CustomDomainReviewView lookup error]:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    resolveDomain();
    return () => {
      isMounted = false;
    };
  }, [hostname]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-100/70 via-white to-slate-50 flex flex-col justify-center items-center py-8 px-4 sm:px-6 font-sans">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-100 p-8 space-y-6 animate-pulse">
          <div className="w-20 h-20 bg-slate-200 rounded-2xl mx-auto"></div>
          <div className="h-6 bg-slate-200 rounded-xl w-3/4 mx-auto"></div>
          <div className="h-4 bg-slate-100 rounded-lg w-1/2 mx-auto"></div>
          <div className="pt-6 border-t border-slate-100 flex justify-center gap-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="w-10 h-10 bg-slate-200 rounded-full"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!business) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-100/70 via-white to-slate-50 flex flex-col justify-center items-center py-8 px-4 sm:px-6 font-sans">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-200/80 p-8 text-center space-y-5">
          <div className="w-16 h-16 bg-slate-100 text-slate-600 rounded-2xl flex items-center justify-center mx-auto border border-slate-200">
            <Globe className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Domínio não associado
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Este domínio ainda não foi associado a nenhum estabelecimento.
            </p>
            <p className="text-xs font-mono text-slate-400 pt-1">{hostname}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <PublicReviewPage
      key={business.id}
      slug={business.slug}
      businessOverride={business}
      isCustomDomain={true}
      onBackToApp={undefined}
    />
  );
}

export default function App() {
  const [customDomainHost] = useState<string | null>(() => getCustomDomainHostname());

  const [nfcId, setNfcId] = useState<string | null>(() => {
    const rawNfc = extractNfcPlateId();
    if (rawNfc) {
      const fast = findFastNfcPlate(rawNfc);
      const fastSlug = fast?.merchant_slug || extractSlugFromUrl(fast?.redirect_url);
      if (fast && fast.status === 'active' && fastSlug) {
        return null;
      }
    }
    return rawNfc;
  });

  const [reviewSlug, setReviewSlug] = useState<string | null>(() => {
    const rawNfc = extractNfcPlateId();
    if (rawNfc) {
      const fast = findFastNfcPlate(rawNfc);
      const fastSlug = fast?.merchant_slug || extractSlugFromUrl(fast?.redirect_url);
      if (fast && fast.status === 'active' && fastSlug) {
        return fastSlug;
      }
    }
    return extractReviewSlug();
  });

  useEffect(() => {
    if (customDomainHost) return;

    const handleUrl = () => {
      const nid = extractNfcPlateId();
      if (nid) {
        const fast = findFastNfcPlate(nid);
        const fastSlug = fast?.merchant_slug || extractSlugFromUrl(fast?.redirect_url);
        if (fast && fast.status === 'active' && fastSlug) {
          setNfcId(null);
          setReviewSlug(fastSlug);
          if (window.history.replaceState) {
            try {
              window.history.replaceState(null, '', `/?b=${encodeURIComponent(fastSlug)}`);
            } catch {
              // ignore history API restriction
            }
          }
          return;
        }
        setNfcId(nid);
        return;
      }
      const rslug = extractReviewSlug();
      if (rslug) {
        setReviewSlug(rslug);
      }
    };

    window.addEventListener('popstate', handleUrl);
    window.addEventListener('hashchange', handleUrl);

    return () => {
      window.removeEventListener('popstate', handleUrl);
      window.removeEventListener('hashchange', handleUrl);
    };
  }, [customDomainHost]);

  // 100% Custom Domain Auto-Resolution (Oculta totalmente Login e Painel Admin)
  if (customDomainHost) {
    return <CustomDomainReviewView hostname={customDomainHost} />;
  }

  // 100% Public & Anonymous NFC QR Redirect (No Auth Required)
  if (nfcId) {
    return (
      <NfcRedirectPage
        plateId={nfcId}
        onPlateResolved={(slug) => {
          setNfcId(null);
          setReviewSlug(slug);
          if (window.history.replaceState) {
            try {
              window.history.replaceState(null, '', `/?b=${encodeURIComponent(slug)}`);
            } catch {
              // ignore history API restriction
            }
          }
        }}
      />
    );
  }

  // 100% Public & Anonymous Customer Review Page (No Auth Required)
  if (reviewSlug) {
    return (
      <PublicReviewPage
        slug={reviewSlug}
        businessOverride={null}
        onBackToApp={undefined}
      />
    );
  }

  return (
    <AuthProvider>
      <MainAppContent />
    </AuthProvider>
  );
}
