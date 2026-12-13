import React, { useState, useMemo, useEffect } from 'react';
import { supabase, uploadPlatformLogo, uploadImageToStorage } from '../../lib/supabase';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';
export const revalidate = 0;

import {
  ShieldAlert,
  Building,
  Users,
  Star,
  AlertTriangle,
  CheckCircle,
  Plus,
  ExternalLink,
  Edit2,
  Trash2,
  Lock,
  Unlock,
  Sliders,
  DollarSign,
  Search,
  Save,
  LogIn,
  QrCode,
  Copy,
  Check,
  RefreshCw,
  Store,
  Upload,
  Image as ImageIcon,
  X,
  Radio,
  Wand2,
  Loader2,
  Globe,
  Ticket,
  CalendarPlus,
  Crown,
  Phone,
  ArrowUpRight,
  RotateCcw
} from 'lucide-react';
import { Business, Customer, Review, RecoveryCase, Plan, PlatformSettings, SubscriptionStatus } from '../../types';
import { useAuth } from '../../context/AuthContext';
import {
  createBusiness,
  updateBusiness,
  deleteBusiness,
  savePlatformSettings,
  savePlatformLogoUrl,
  sanitizePlatformLogoUrl,
  isMatchingBusiness,
  getBusinessSubscriptionState,
  formatPlanBillingLabel
} from '../../lib/dbService';
import {
  getMerchantReviewUrl,
  normalizeCustomDomain,
  normalizeRedirectUrl,
  slugify,
  normalizeGoogleReviewUrl,
  convertGoogleMapsToReviewUrl
} from '../../lib/urlHelper';
import { QrCodeModal } from '../common/QrCodeModal';
import { BusinessLogo } from '../common/BusinessLogo';
import { BRAND_LOGO_URL } from '../common/BrandLogo';
import { NfcPlatesManagement } from './NfcPlatesManagement';
import { SaasPlansManager } from './SaasPlansManager';
import { CouponTemplatesManager } from './CouponTemplatesManager';

interface SuperAdminDashboardProps {
  businesses: Business[];
  allReviews: Review[];
  allCustomers: Customer[];
  allRecoveryCases: RecoveryCase[];
  plans: Plan[];
  settings: PlatformSettings | null;
  onPlansUpdated: (plans: Plan[]) => void;
  onSettingsUpdated?: (settings: PlatformSettings) => void;
  onImpersonateBusiness: (business: Business) => void;
}

export const SuperAdminDashboard: React.FC<SuperAdminDashboardProps> = ({
  businesses,
  allReviews,
  allCustomers,
  allRecoveryCases,
  plans,
  settings,
  onPlansUpdated,
  onSettingsUpdated,
  onImpersonateBusiness
}) => {
  const { changePassword, currentUser, updateBusinessInState } = useAuth();
  const [activeTab, setActiveTab] = useState<'merchants' | 'plans' | 'templates' | 'settings' | 'nfc'>('merchants');
  const [searchBiz, setSearchBiz] = useState('');
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [qrModalBiz, setQrModalBiz] = useState<Business | null>(null);
  const [copiedBizId, setCopiedBizId] = useState<string | null>(null);
  const [directBusinesses, setDirectBusinesses] = useState<Business[]>([]);

  useEffect(() => {
    try {
      localStorage.removeItem('reputaflow_deleted_businesses_v1');
    } catch {
      // ignore
    }

    let isMounted = true;
    const fetchAllGlobalBusinesses = async () => {
      try {
        // Super Admin: leitura global irrestrita da tabela businesses sem qualquer filtro owner_id
        const { data, error } = await supabase
          .from('businesses')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && data && isMounted) {
          const mapped: Business[] = data.map((row: any) => ({
            id: String(row.id),
            name: String(row.name || 'Comércio Sem Nome'),
            slug: String(row.slug || '').toLowerCase(),
            customDomain: normalizeCustomDomain(row.custom_domain || row.customDomain) || undefined,
            customRedirectUrl:
              normalizeRedirectUrl(row.custom_redirect_url || row.customRedirectUrl).normalized ||
              undefined,
            category: String(row.category || 'Comércio & Serviços'),
            phone: String(row.phone || ''),
            email: String(row.email || ''),
            address: String(row.address || ''),
            status: (row.status === 'suspended' || row.status === 'pending') ? row.status : 'active',
            planId: String(row.plan_id || row.planId || 'trial_7d'),
            subscriptionStatus:
              row.subscription_status === 'trial' ||
              row.subscription_status === 'active' ||
              row.subscription_status === 'frozen'
                ? row.subscription_status
                : row.status === 'suspended'
                ? 'frozen'
                : 'active',
            trialEndsAt: row.trial_ends_at ?? row.trialEndsAt ?? null,
            unlockedTemplateIds: Array.isArray(row.unlocked_template_ids)
              ? row.unlocked_template_ids.map(String)
              : Array.isArray(row.unlockedTemplateIds)
              ? row.unlockedTemplateIds.map(String)
              : [],
            ownerId: String(row.owner_id || row.ownerId || ''),
            googleReviewUrl: row.google_review_url || row.googleReviewUrl || undefined,
            logoUrl: row.logo_url || row.logoUrl || undefined,
            currency: row.currency === 'BRL' ? 'BRL' : 'EUR',
            createdAt: row.created_at || row.createdAt || new Date().toISOString(),
            password: row.password || 'reputa123',
            recoveryCouponEnabled:
              row.recovery_coupon_enabled !== undefined && row.recovery_coupon_enabled !== null
                ? Boolean(row.recovery_coupon_enabled)
                : undefined,
            recoveryCouponTitle: row.recovery_coupon_title ?? undefined,
            recoveryCouponOffer: row.recovery_coupon_offer ?? undefined,
            recoveryCouponCode: row.recovery_coupon_code ?? undefined,
            recoveryCouponValidityDays:
              row.recovery_coupon_validity_days !== undefined && row.recovery_coupon_validity_days !== null
                ? Number(row.recovery_coupon_validity_days)
                : undefined,
            recoveryCouponRules: row.recovery_coupon_rules ?? undefined,
            recoveryBannerUrl: row.recovery_banner_url ?? undefined,
            recoveryBannerType:
              row.recovery_banner_type === 'thin' ||
              row.recovery_banner_type === 'wide' ||
              row.recovery_banner_type === 'vertical'
                ? row.recovery_banner_type
                : undefined
          }));
          setDirectBusinesses(mapped);
        }
      } catch (err) {
        console.error('[SuperAdmin] Erro ao buscar businesses:', err);
      }
    };

    fetchAllGlobalBusinesses();
    return () => {
      isMounted = false;
    };
  }, [activeTab, businesses.length]);

  const effectiveBusinesses = useMemo(() => {
    if (businesses.length >= directBusinesses.length && businesses.length > 0) {
      return businesses;
    }
    return directBusinesses.length > 0 ? directBusinesses : businesses;
  }, [businesses, directBusinesses]);

  // Admin Change Password States
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [adminPasswordStatus, setAdminPasswordStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [adminPasswordError, setAdminPasswordError] = useState('');

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminPassword.trim() || newAdminPassword.length < 6) {
      setAdminPasswordStatus('error');
      setAdminPasswordError('A senha deve conter pelo menos 6 caracteres.');
      return;
    }

    setAdminPasswordStatus('loading');
    try {
      await changePassword(newAdminPassword);
      setAdminPasswordStatus('success');
      setNewAdminPassword('');
      setTimeout(() => setAdminPasswordStatus('idle'), 4000);
    } catch (err: any) {
      console.error(err);
      setAdminPasswordStatus('error');
      setAdminPasswordError(err.message || 'Erro ao alterar a senha. Tente novamente.');
    }
  };

  // Create Business Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newBizName, setNewBizName] = useState('');
  const [newBizSlug, setNewBizSlug] = useState('');
  const [newBizCustomDomain, setNewBizCustomDomain] = useState('');
  const [newBizCustomRedirectUrl, setNewBizCustomRedirectUrl] = useState('');
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(false);
  const [newBizCategory, setNewBizCategory] = useState('');
  const [newBizPhone, setNewBizPhone] = useState('');
  const [newBizEmail, setNewBizEmail] = useState('');
  const [newBizPassword, setNewBizPassword] = useState('');
  const [newBizAddress, setNewBizAddress] = useState('');
  const [newBizPlan, setNewBizPlan] = useState('trial_7d');
  const [newBizGoogleUrl, setNewBizGoogleUrl] = useState('');
  const [newBizLogoUrl, setNewBizLogoUrl] = useState('');
  const [uploadingModalLogo, setUploadingModalLogo] = useState(false);
  const [modalLogoPreview, setModalLogoPreview] = useState<string>('');
  const [newBizCurrency, setNewBizCurrency] = useState<'EUR' | 'BRL'>('EUR');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [convertingAdminGoogleUrl, setConvertingAdminGoogleUrl] = useState(false);

  const handleConvertAdminGoogleUrl = async () => {
    if (!newBizGoogleUrl.trim()) return;
    setConvertingAdminGoogleUrl(true);
    try {
      const res = await convertGoogleMapsToReviewUrl(newBizGoogleUrl);
      if (res.success && res.reviewUrl) {
        setNewBizGoogleUrl(res.reviewUrl);
        showToast('Link do Google Reviews configurado e otimizado com sucesso!', 'success');
      } else {
        showToast(res.message || 'Não foi possível converter o link do Maps.', 'error');
      }
    } catch (err: any) {
      showToast('Erro ao converter link: ' + (err.message || 'Tente novamente.'), 'error');
    } finally {
      setConvertingAdminGoogleUrl(false);
    }
  };
  const handleModalLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setCreateError('Por favor, selecione um ficheiro de imagem válido (PNG, JPG, WebP ou SVG).');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setCreateError('O ficheiro é demasiado grande. Escolha uma imagem de até 15 MB.');
      return;
    }

    setUploadingModalLogo(true);
    setCreateError(null);

    try {
      const targetSlug = slugify(newBizSlug || newBizName) || 'new-merchant';
      const publicUrl = await uploadImageToStorage(file, 'logos', {
        businessSlug: targetSlug,
        maxWidth: 600,
        quality: 0.82
      });
      setNewBizLogoUrl(publicUrl);
      setModalLogoPreview(publicUrl);
    } catch (err: any) {
      console.error('Modal logo upload error:', err);
      setCreateError(err?.message || 'Erro ao enviar logótipo para o Supabase Storage.');
    } finally {
      if (e.target) e.target.value = '';
      setUploadingModalLogo(false);
    }
  };

  // Business Deletion & Plan Activation Modal States
  const [businessToDelete, setBusinessToDelete] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [planChangeBiz, setPlanChangeBiz] = useState<Business | null>(null);
  const [savingPlanChange, setSavingPlanChange] = useState(false);
  const [busySubBizId, setBusySubBizId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Edit Business Modal State (Passo 1 & 2)
  const [editingBusiness, setEditingBusiness] = useState<Business | null>(null);
  const [editBizName, setEditBizName] = useState('');
  const [editBizSlug, setEditBizSlug] = useState('');
  const [editBizCustomDomain, setEditBizCustomDomain] = useState('');
  const [editBizCustomRedirectUrl, setEditBizCustomRedirectUrl] = useState('');
  const [editBizCategory, setEditBizCategory] = useState('');
  const [editBizPhone, setEditBizPhone] = useState('');
  const [editBizEmail, setEditBizEmail] = useState('');
  const [editBizAddress, setEditBizAddress] = useState('');
  const [editBizPlan, setEditBizPlan] = useState('plan_pro');
  const [editBizCurrency, setEditBizCurrency] = useState<'EUR' | 'BRL'>('EUR');
  const [editBizGoogleUrl, setEditBizGoogleUrl] = useState('');
  const [editBizLogoUrl, setEditBizLogoUrl] = useState('');
  const [uploadingEditLogo, setUploadingEditLogo] = useState(false);
  const [editBizStatus, setEditBizStatus] = useState<'active' | 'suspended'>('active');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const handleEditModalLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingBusiness) return;

    setUploadingEditLogo(true);
    setEditError(null);
    try {
      const targetSlug =
        slugify(editBizSlug || editBizName || editingBusiness.slug) || editingBusiness.id;
      const publicUrl = await uploadImageToStorage(file, 'logos', {
        businessSlug: targetSlug,
        maxWidth: 600,
        quality: 0.82
      });
      setEditBizLogoUrl(publicUrl);
      showToast('Logótipo enviado para o Storage! Clique em Guardar Alterações.', 'success');
    } catch (err: any) {
      console.error('Edit modal logo upload error:', err);
      setEditError(err?.message || 'Erro ao enviar logótipo para o Supabase Storage.');
    } finally {
      if (e.target) e.target.value = '';
      setUploadingEditLogo(false);
    }
  };

  const handleOpenEditModal = (biz: Business) => {
    setEditingBusiness(biz);
    setEditBizName(biz.name);
    setEditBizSlug(biz.slug);
    setEditBizCustomDomain(biz.customDomain || '');
    setEditBizCustomRedirectUrl(biz.customRedirectUrl || '');
    setEditBizCategory(biz.category || '');
    setEditBizPhone(biz.phone || '');
    setEditBizEmail(biz.email || '');
    setEditBizAddress(biz.address || '');
    setEditBizPlan(biz.planId || 'plan_pro');
    setEditBizCurrency(biz.currency || 'EUR');
    setEditBizGoogleUrl(biz.googleReviewUrl || '');
    setEditBizLogoUrl(biz.logoUrl || '');
    setEditBizStatus(biz.status === 'suspended' ? 'suspended' : 'active');
    setEditError(null);
  };

  const handleSaveEditBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBusiness) return;

    const cleanName = editBizName.trim();
    if (!cleanName) {
      setEditError('Por favor, informe o nome do estabelecimento.');
      return;
    }

    const cleanSlug = slugify(editBizSlug || cleanName);
    if (!cleanSlug) {
      setEditError('Por favor, indique um slug válido (letras ou números).');
      return;
    }

    setSavingEdit(true);
    setEditError(null);

    try {
      // Verificar duplicidade de slug em memória
      const localDup = effectiveBusinesses.find(
        (b) => b.id !== editingBusiness.id && b.slug.toLowerCase().trim() === cleanSlug.toLowerCase()
      );
      if (localDup) {
        setEditError(`O slug "${cleanSlug}" já está a ser utilizado por "${localDup.name}". Escolha outro identificador.`);
        setSavingEdit(false);
        return;
      }

      // Verificar duplicidade de slug no Supabase
      try {
        const { data: dupRows, error: dupErr } = await supabase
          .from('businesses')
          .select('id, name, slug')
          .eq('slug', cleanSlug)
          .neq('id', editingBusiness.id);
        if (!dupErr && Array.isArray(dupRows) && dupRows.length > 0) {
          const conflictName = dupRows[0]?.name ? ` ("${dupRows[0].name}")` : '';
          setEditError(`O slug "${cleanSlug}" já está em uso por outro estabelecimento${conflictName}.`);
          setSavingEdit(false);
          return;
        }
      } catch (dupCheckErr) {
        console.warn('[SuperAdmin slug uniqueness check notice]:', dupCheckErr);
      }

      let normalizedGoogleUrl = (editBizGoogleUrl || '').trim();
      if (normalizedGoogleUrl) {
        const norm = normalizeGoogleReviewUrl(normalizedGoogleUrl);
        if (norm.url) normalizedGoogleUrl = norm.url;
      }

      const cleanCustomDomain = normalizeCustomDomain(editBizCustomDomain);
      const redirValidation = normalizeRedirectUrl(editBizCustomRedirectUrl);
      if (!redirValidation.valid) {
        setEditError(redirValidation.error || 'URL de destino / redirecionamento inválido.');
        setSavingEdit(false);
        return;
      }

      const selectedPlanObj = plans.find((p) => p.id === editBizPlan);
      const isTrialPlan =
        editBizPlan === 'trial_7d' || selectedPlanObj?.billingType === 'gratis_7d';

      let nextSubStatus: SubscriptionStatus = editingBusiness.subscriptionStatus || 'active';
      let nextTrialEndsAt: string | null = editingBusiness.trialEndsAt ?? null;

      if (editBizPlan !== editingBusiness.planId) {
        if (isTrialPlan) {
          const days = selectedPlanObj?.durationDays || 7;
          nextSubStatus = 'trial';
          nextTrialEndsAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
        } else {
          nextSubStatus = 'active';
          nextTrialEndsAt = null;
        }
      }

      // PASSO 1: BLINDAGEM DO PAYLOAD DE UPDATE (inclui explicitamente name, slug, customDomain e customRedirectUrl)
      const payload: Partial<Business> = {
        name: cleanName,
        slug: cleanSlug,
        customDomain: cleanCustomDomain,
        customRedirectUrl: redirValidation.normalized,
        category: editBizCategory.trim() || 'Comércio & Serviços',
        phone: editBizPhone.trim(),
        email: editBizEmail.trim(),
        address: editBizAddress.trim(),
        planId: editBizPlan,
        subscriptionStatus: editBizStatus === 'suspended' ? 'frozen' : nextSubStatus,
        trialEndsAt: nextTrialEndsAt,
        currency: editBizCurrency,
        googleReviewUrl: normalizedGoogleUrl || undefined,
        logoUrl: editBizLogoUrl.trim() || undefined,
        status: editBizStatus
      };

      await updateBusiness(editingBusiness.id, payload);

      const updatedRecord: Business = {
        ...editingBusiness,
        ...payload,
        id: editingBusiness.id,
        name: cleanName,
        slug: cleanSlug,
        customDomain: cleanCustomDomain || undefined,
        customRedirectUrl: redirValidation.normalized || undefined,
        updatedAt: new Date().toISOString()
      };

      updateBusinessInState(updatedRecord);
      setDirectBusinesses((prev) =>
        prev.map((b) => (b.id === editingBusiness.id ? { ...b, ...updatedRecord } : b))
      );

      setEditingBusiness(null);
      showToast('Alterações guardadas com sucesso!', 'success');
    } catch (err: any) {
      console.error('Error saving business edits in SuperAdmin:', err);
      const errMsg = err?.message || 'Erro ao guardar alterações. Tente novamente.';
      setEditError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 5000);
  };

  // Settings State
  const [platformName, setPlatformName] = useState(settings?.platformName || 'ReputaFlow');
  const [platformLogoUrl, setPlatformLogoUrl] = useState<string | null>(
    sanitizePlatformLogoUrl(settings?.platformLogoUrl)
  );
  const [uploadingPlatformLogo, setUploadingPlatformLogo] = useState(false);
  const [removingPlatformLogo, setRemovingPlatformLogo] = useState(false);
  const [supportEmail, setSupportEmail] = useState(settings?.supportEmail || 'suporte@reputaflow.com');
  const [supportWhatsapp, setSupportWhatsapp] = useState(settings?.supportWhatsapp || '351910000000');
  const [defaultGoogleInstructions, setDefaultGoogleInstructions] = useState(
    settings?.defaultGoogleReviewInstructions ||
      'Agradecemos a sua avaliação sincera! O seu feedback ajuda outros clientes na comunidade.'
  );
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    if (settings) {
      setPlatformName(settings.platformName || 'ReputaFlow');
      setPlatformLogoUrl(sanitizePlatformLogoUrl(settings.platformLogoUrl));
      setSupportEmail(settings.supportEmail || 'suporte@reputaflow.com');
      setSupportWhatsapp(settings.supportWhatsapp || '351910000000');
      setDefaultGoogleInstructions(
        settings.defaultGoogleReviewInstructions ||
          'Agradecemos a sua avaliação sincera! O seu feedback ajuda outros clientes na comunidade.'
      );
    }
  }, [
    settings?.platformName,
    settings?.platformLogoUrl,
    settings?.supportEmail,
    settings?.supportWhatsapp
  ]);

  const handlePlatformLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingPlatformLogo(true);
    try {
      const publicUrl = await uploadPlatformLogo(file);
      const { settings: updated } = await savePlatformLogoUrl(publicUrl);
      setPlatformLogoUrl(updated.platformLogoUrl || null);
      if (onSettingsUpdated) {
        onSettingsUpdated(updated);
      }
      showToast('Logótipo oficial da plataforma atualizado com sucesso!', 'success');
    } catch (err: any) {
      console.error('[SuperAdmin] Platform logo upload error:', err);
      showToast(err?.message || 'Erro ao enviar logótipo para o Supabase Storage.', 'error');
    } finally {
      setUploadingPlatformLogo(false);
    }
  };

  const handleRemovePlatformLogo = async () => {
    setRemovingPlatformLogo(true);
    try {
      const { settings: updated } = await savePlatformLogoUrl(null);
      setPlatformLogoUrl(null);
      if (onSettingsUpdated) {
        onSettingsUpdated(updated);
      }
      showToast('Logótipo oficial restaurado para o padrão da plataforma.', 'success');
    } catch (err: any) {
      console.error('[SuperAdmin] Restore platform logo error:', err);
      showToast(err?.message || 'Erro ao restaurar o logótipo padrão.', 'error');
    } finally {
      setRemovingPlatformLogo(false);
    }
  };

  // Global Metrics (Section 7)
  const globalStats = useMemo(() => {
    const totalBusinesses = effectiveBusinesses.length;
    const activeBusinesses = effectiveBusinesses.filter((b) => b.status === 'active').length;
    const pendingBusinesses = effectiveBusinesses.filter((b) => b.status === 'pending').length;
    const suspendedBusinesses = effectiveBusinesses.filter((b) => b.status === 'suspended').length;
    const totalReviews = allReviews.length;
    const totalCustomers = allCustomers.length;
    const totalCases = allRecoveryCases.length;
    const resolvedCases = allRecoveryCases.filter(
      (c) => c.status === 'resolvido' || c.status === 'cliente_recuperado'
    ).length;
    const avgGlobalRating =
      totalReviews > 0
        ? (allReviews.reduce((acc, r) => acc + r.rating, 0) / totalReviews).toFixed(1)
        : '0.0';

    return {
      totalBusinesses,
      activeBusinesses,
      pendingBusinesses,
      suspendedBusinesses,
      totalReviews,
      totalCustomers,
      totalCases,
      resolvedCases,
      avgGlobalRating
    };
  }, [effectiveBusinesses, allReviews, allCustomers, allRecoveryCases]);

  const filteredBusinesses = useMemo(() => {
    const q = searchBiz.toLowerCase();
    return effectiveBusinesses.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        (b.email || '').toLowerCase().includes(q) ||
        b.slug.toLowerCase().includes(q) ||
        (b.customDomain || '').toLowerCase().includes(q)
    );
  }, [effectiveBusinesses, searchBiz]);

  const handleCreateBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBizName.trim()) {
      setCreateError('Por favor, informe o nome do estabelecimento.');
      showToast('Por favor, informe o nome do estabelecimento.', 'error');
      return;
    }

    setCreating(true);
    setCreateError(null);

    try {
      let slugClean = slugify(newBizSlug || newBizName);
      if (!slugClean) {
        slugClean = `loja-${Date.now().toString(36)}`;
      }

      // Validação e garantia de slug único na lista de comércios
      let finalSlug = slugClean;
      let counter = 2;
      while (businesses.some((b) => b.slug.toLowerCase() === finalSlug.toLowerCase())) {
        finalSlug = `${slugClean}-${counter}`;
        counter++;
      }

      const finalEmail = (newBizEmail.trim() || `${finalSlug}@reputaflow.com`).toLowerCase();
      const ownerId = currentUser?.uid || `owner_${finalSlug}_${Date.now().toString(36).slice(-4)}`;

      const cleanCustomDomain = normalizeCustomDomain(newBizCustomDomain);
      const redirValidation = normalizeRedirectUrl(newBizCustomRedirectUrl);
      if (!redirValidation.valid) {
        setCreateError(redirValidation.error || 'URL de destino / redirecionamento inválido.');
        setCreating(false);
        return;
      }

      const selectedPlanObj = plans.find((p) => p.id === newBizPlan);
      const isTrialSelected =
        newBizPlan === 'trial_7d' || selectedPlanObj?.billingType === 'gratis_7d';
      const trialDays = selectedPlanObj?.durationDays || 7;
      const trialEndsAt = isTrialSelected
        ? new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000).toISOString()
        : null;

      const businessData: Omit<Business, 'id'> = {
        name: newBizName.trim(),
        slug: finalSlug,
        customDomain: cleanCustomDomain || undefined,
        customRedirectUrl: redirValidation.normalized || undefined,
        category: newBizCategory.trim() || 'Comércio & Serviços',
        phone: newBizPhone.trim(),
        email: finalEmail,
        address: newBizAddress.trim(),
        status: 'active',
        planId: newBizPlan,
        subscriptionStatus: isTrialSelected ? 'trial' : 'active',
        trialEndsAt,
        unlockedTemplateIds: [],
        ownerId,
        currency: newBizCurrency,
        createdAt: new Date().toISOString(),
        password: newBizPassword.trim() || 'reputa123'
      };

      if (newBizLogoUrl.trim()) {
        businessData.logoUrl = newBizLogoUrl.trim();
      }
      if (newBizGoogleUrl.trim()) {
        const norm = normalizeGoogleReviewUrl(newBizGoogleUrl.trim());
        businessData.googleReviewUrl = norm.url || newBizGoogleUrl.trim();
      }

      const createdName = newBizName.trim();
      console.log('[SuperAdmin] Criando novo estabelecimento com dados:', businessData);
      const createdBiz = await createBusiness(businessData);

      setShowCreateModal(false);
      setNewBizName('');
      setNewBizSlug('');
      setNewBizCustomDomain('');
      setNewBizCustomRedirectUrl('');
      setIsSlugManuallyEdited(false);
      setNewBizCategory('');
      setNewBizPhone('');
      setNewBizEmail('');
      setNewBizPassword('');
      setNewBizAddress('');
      setNewBizGoogleUrl('');
      setNewBizLogoUrl('');
      setModalLogoPreview('');
      setNewBizCurrency('EUR');
      setCreateError(null);
      setQrModalBiz(createdBiz);
      showToast(`Estabelecimento "${createdName}" e QR Code (/qr/${createdBiz.slug}) criados automaticamente!`, 'success');
      setSuccessBanner(`Estabelecimento "${createdName}" cadastrado com sucesso! O QR Code exclusivo (/qr/${createdBiz.slug}) já está ativo.`);
      setTimeout(() => setSuccessBanner(null), 8000);
    } catch (err: any) {
      console.error('Error creating business in SuperAdmin:', err);
      const errMsg = err?.message || 'Ocorreu um erro ao salvar o estabelecimento. Verifique os dados.';
      setCreateError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setCreating(false);
    }
  };

  const syncUpdatedBizLocally = (updatedBiz: Business) => {
    updateBusinessInState(updatedBiz);
    setDirectBusinesses((prev) =>
      prev.map((item) => (item.id === updatedBiz.id ? { ...item, ...updatedBiz } : item))
    );
  };

  const handleRenewTrial7Days = async (biz: Business) => {
    setBusySubBizId(biz.id);
    try {
      const nextEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const payload: Partial<Business> = {
        subscriptionStatus: 'trial',
        trialEndsAt: nextEndsAt,
        status: 'active'
      };
      await updateBusiness(biz.id, payload);
      syncUpdatedBizLocally({ ...biz, ...payload });
      showToast(`Teste grátis de "${biz.name}" renovado por +7 dias.`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao renovar teste de 7 dias.', 'error');
    } finally {
      setBusySubBizId(null);
    }
  };

  const handleActivatePlanForBiz = async (biz: Business, plan: Plan) => {
    setSavingPlanChange(true);
    try {
      const isTrial = plan.id === 'trial_7d' || plan.billingType === 'gratis_7d';
      const payload: Partial<Business> = {
        planId: plan.id,
        subscriptionStatus: isTrial ? 'trial' : 'active',
        trialEndsAt: isTrial
          ? new Date(Date.now() + (plan.durationDays || 7) * 24 * 60 * 60 * 1000).toISOString()
          : null,
        status: 'active'
      };
      await updateBusiness(biz.id, payload);
      syncUpdatedBizLocally({ ...biz, ...payload });
      setPlanChangeBiz(null);
      showToast(
        `Plano "${plan.name}" ativado para "${biz.name}". Painel descongelado.`,
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Erro ao alterar o plano do estabelecimento.', 'error');
    } finally {
      setSavingPlanChange(false);
    }
  };

  const handleToggleFreeze = async (biz: Business) => {
    const subInfo = getBusinessSubscriptionState(biz);
    const shouldFreeze = !subInfo.isFrozen;
    setBusySubBizId(biz.id);
    try {
      const payload: Partial<Business> = shouldFreeze
        ? { subscriptionStatus: 'frozen', status: 'suspended' }
        : { subscriptionStatus: 'active', trialEndsAt: null, status: 'active' };
      await updateBusiness(biz.id, payload);
      syncUpdatedBizLocally({ ...biz, ...payload });
      showToast(
        shouldFreeze
          ? `Painel de "${biz.name}" congelado.`
          : `Painel de "${biz.name}" descongelado e ativo.`,
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Erro ao alterar estado do painel.', 'error');
    } finally {
      setBusySubBizId(null);
    }
  };

  const confirmDeleteBusiness = async () => {
    if (!businessToDelete) return;
    setDeleting(true);
    try {
      await deleteBusiness(businessToDelete.id);
      setDirectBusinesses((prev) => prev.filter((item) => item.id !== businessToDelete.id));
      showToast(`Estabelecimento "${businessToDelete.name}" excluído com sucesso!`, 'success');
    } catch (err) {
      console.error('Error deleting business:', err);
      showToast('Erro ao excluir estabelecimento.', 'error');
    } finally {
      setDeleting(false);
      setBusinessToDelete(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const updatedSettings: PlatformSettings = {
        id: 'default',
        platformName,
        platformLogoUrl,
        supportEmail,
        supportWhatsapp: supportWhatsapp.replace(/\D/g, '') || '351910000000',
        defaultGoogleReviewInstructions: defaultGoogleInstructions,
        allowPublicRegistration: true
      };
      const saved = await savePlatformSettings(updatedSettings);
      if (onSettingsUpdated) {
        onSettingsUpdated(saved);
      }
      showToast('Parâmetros globais guardados com sucesso!', 'success');
    } catch (err: any) {
      console.error('Error saving settings:', err);
      showToast(err?.message || 'Erro ao guardar parâmetros globais.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Super Admin Top Header */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-500/20 text-rose-300 border border-rose-500/30 rounded-full text-xs font-bold">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Painel Central Super Admin</span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Gestão Global da Plataforma
            </h1>
            <p className="text-slate-400 text-xs max-w-xl">
              Supervisão de todos os estabelecimentos comerciais, planos contratados, parâmetros globais e acesso irrestrito aos CRMs.
            </p>
          </div>

          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs transition shadow-md shadow-indigo-900/40 shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Comerciante</span>
          </button>
        </div>
      </div>

      {successBanner && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl flex items-center justify-between text-xs font-semibold shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successBanner}</span>
          </div>
          <button
            onClick={() => setSuccessBanner(null)}
            className="text-emerald-700 hover:text-emerald-900 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* Global Metrics Cards (Section 7) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 sm:gap-4">
        {/* Total Comerciantes */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
            Comerciantes
          </span>
          <div className="text-2xl font-black text-slate-900">{globalStats.totalBusinesses}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {globalStats.activeBusinesses} ativos • {globalStats.suspendedBusinesses} suspensos
          </div>
        </div>

        {/* Comerciantes Ativos */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
            Comerciantes Ativos
          </span>
          <div className="text-2xl font-black text-emerald-600">{globalStats.activeBusinesses}</div>
          <div className="text-[11px] text-emerald-600 font-medium mt-0.5">Em operação</div>
        </div>

        {/* Total Avaliações */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
            Total Avaliações
          </span>
          <div className="text-2xl font-black text-slate-900">{globalStats.totalReviews}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Em todos os espaços</div>
        </div>

        {/* Média Global */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
            Média Global
          </span>
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-black text-slate-900">{globalStats.avgGlobalRating}</span>
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Satisfação média</div>
        </div>

        {/* Total Clientes CRM */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
            Total de Clientes
          </span>
          <div className="text-2xl font-black text-slate-900">{globalStats.totalCustomers}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Registados nos CRMs</div>
        </div>

        {/* Casos de Recuperação */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
            Casos Recuperação
          </span>
          <div className="text-2xl font-black text-amber-600">{globalStats.totalCases}</div>
          <div className="text-[11px] text-emerald-600 font-medium mt-0.5">
            {globalStats.resolvedCases} resolvidos
          </div>
        </div>
      </div>

      {/* Navigation Subtabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto scrollbar-none max-w-full -mx-1 px-1">
        <button
          onClick={() => setActiveTab('merchants')}
          className={`py-2 px-4 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap min-h-[40px] ${
            activeTab === 'merchants'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Building className="w-4 h-4" />
          <span>Comerciantes ({businesses.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('plans')}
          className={`py-2 px-4 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap min-h-[40px] cursor-pointer ${
            activeTab === 'plans'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <DollarSign className="w-4 h-4" strokeWidth={1.75} />
          <span>Planos SaaS ({plans.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('templates')}
          className={`py-2 px-4 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap min-h-[40px] cursor-pointer ${
            activeTab === 'templates'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Ticket className="w-4 h-4" strokeWidth={1.75} />
          <span>Modelos de Cupões</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`py-2 px-4 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap min-h-[40px] cursor-pointer ${
            activeTab === 'settings'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Sliders className="w-4 h-4" strokeWidth={1.75} />
          <span>Parâmetros Globais</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('nfc')}
          className={`py-2 px-4 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap min-h-[40px] cursor-pointer ${
            activeTab === 'nfc'
              ? 'bg-[#4285F4] text-white shadow-xs'
              : 'text-[#1A73E8] bg-[#4285F4]/10 hover:bg-[#4285F4]/15 border border-[#4285F4]/25'
          }`}
        >
          <QrCode className="w-4 h-4" strokeWidth={1.75} />
          <span>Gestão de Placas NFC / QR Dinâmico</span>
        </button>
      </div>

      {/* TAB 1: COMERCIANTES MANAGEMENT */}
      {activeTab === 'merchants' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center gap-4">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Filtrar por nome, slug ou e-mail..."
                value={searchBiz}
                onChange={(e) => setSearchBiz(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto max-w-full">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 uppercase tracking-wider text-[10px] text-slate-400 font-semibold border-b border-slate-100">
                  <tr>
                    <th className="py-3 px-4">Estabelecimento</th>
                    <th className="py-3 px-4">Segmento</th>
                    <th className="py-3 px-4">Avaliações</th>
                    <th className="py-3 px-4">Contacto</th>
                    <th className="py-3 px-4">Plano</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBusinesses.map((b) => {
                    const bizReviews = allReviews.filter(
                      (r) => isMatchingBusiness(r.businessId, b.id) || isMatchingBusiness(r.businessId, b.slug)
                    );
                    const bizAvg =
                      bizReviews.length > 0
                        ? (bizReviews.reduce((acc, r) => acc + r.rating, 0) / bizReviews.length).toFixed(1)
                        : '0.0';
                    const bizCases = allRecoveryCases.filter(
                      (c) => isMatchingBusiness(c.businessId, b.id) || isMatchingBusiness(c.businessId, b.slug)
                    ).length;

                    const bizPlanObj = plans.find((p) => p.id === b.planId);
                    const subInfo = getBusinessSubscriptionState(b);
                    const isBusySub = busySubBizId === b.id;

                    return (
                    <tr key={b.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <BusinessLogo
                            url={b.logoUrl}
                            name={b.name}
                            size="sm"
                            rounded="rounded-lg"
                          />
                          <div>
                            <div className="font-bold text-slate-900">{b.name}</div>
                            <div className="text-[11px] text-slate-400 font-mono">?b={b.slug}</div>
                            {b.customDomain && (
                              <div className="mt-1">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-mono font-semibold">
                                  <Globe className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                                  <span>{b.customDomain}</span>
                                </span>
                              </div>
                            )}
                            {b.customRedirectUrl && (
                              <div className="mt-1">
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-[10px] font-mono font-semibold max-w-[220px]"
                                  title={`Redirecionamento ativo: ${b.customRedirectUrl}`}
                                >
                                  <ArrowUpRight className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                                  <span className="truncate">
                                    {b.customRedirectUrl.replace(/^https?:\/\//i, '')}
                                  </span>
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        {b.category || 'Não definido'}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 font-bold text-slate-800 tabular-nums">
                          <span>{bizAvg}</span>
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          <span className="text-[11px] font-normal text-slate-500">({bizReviews.length})</span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {bizReviews.length === 0 ? 'Sem avaliações' : `${bizCases} caso(s) recup.`}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-slate-800 font-medium">{b.phone}</div>
                        <div className="text-[11px] text-slate-400">{b.email}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-semibold text-[11px] whitespace-nowrap">
                          {bizPlanObj?.name || b.planId?.replace('plan_', '') || 'Standard'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap tabular-nums ${
                            subInfo.state === 'active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : subInfo.state === 'trial'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {subInfo.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1 flex-wrap">
                          {/* +7 Dias (Renovar Teste) */}
                          <button
                            type="button"
                            disabled={isBusySub}
                            onClick={() => handleRenewTrial7Days(b)}
                            title="Renovar teste grátis (+7 dias)"
                            className="py-1 px-2 rounded-lg text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 transition inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                          >
                            <CalendarPlus className="w-3 h-3" strokeWidth={1.75} />
                            <span>+7 Dias</span>
                          </button>

                          {/* Alterar / Ativar Plano */}
                          <button
                            type="button"
                            onClick={() => setPlanChangeBiz(b)}
                            title="Alterar ou ativar plano pago"
                            className="py-1 px-2 rounded-lg text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80 transition inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <Crown className="w-3 h-3" strokeWidth={1.75} />
                            <span>Plano</span>
                          </button>

                          {/* Copiar Link de Avaliação */}
                          <button
                            type="button"
                            onClick={() => {
                              const url = getMerchantReviewUrl(b);
                              navigator.clipboard.writeText(url);
                              setCopiedBizId(b.id);
                              setTimeout(() => setCopiedBizId(null), 2500);
                            }}
                            title="Copiar link de avaliação pública"
                            className={`p-1.5 rounded-lg text-xs transition flex items-center gap-1 cursor-pointer ${
                              copiedBizId === b.id
                                ? 'bg-emerald-50 text-emerald-700 font-bold border border-emerald-200'
                                : 'text-slate-400 hover:text-indigo-600 hover:bg-indigo-50'
                            }`}
                          >
                            {copiedBizId === b.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {/* Ver QR Code */}
                          <button
                            type="button"
                            onClick={() => setQrModalBiz(b)}
                            title="Ver e descarregar QR Code deste estabelecimento"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>

                          {/* Abrir Link em Nova Aba */}
                          <a
                            href={getMerchantReviewUrl(b)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Abrir página de avaliação em nova aba"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>

                          {/* Aceder ao CRM */}
                          <button
                            type="button"
                            onClick={() => onImpersonateBusiness(b)}
                            title="Aceder ao CRM deste estabelecimento"
                            className="py-1 px-2.5 rounded-lg text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <LogIn className="w-3.5 h-3.5" />
                            <span>CRM</span>
                          </button>

                          {/* Editar Estabelecimento */}
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(b)}
                            title="Editar dados deste estabelecimento"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Congelar / Descongelar */}
                          <button
                            type="button"
                            disabled={isBusySub}
                            onClick={() => handleToggleFreeze(b)}
                            title={subInfo.isFrozen ? 'Descongelar painel' : 'Congelar painel'}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
                          >
                            {subInfo.isFrozen ? (
                              <Unlock className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <Lock className="w-4 h-4 text-amber-500" />
                            )}
                          </button>

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => setBusinessToDelete({ id: b.id, name: b.name })}
                            title="Excluir"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                  })}

                  {filteredBusinesses.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-12 px-4 text-center">
                        <div className="max-w-sm mx-auto space-y-3">
                          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                            <Store className="w-6 h-6" />
                          </div>
                          <h4 className="text-sm font-bold text-slate-800">Nenhum comerciante cadastrado</h4>
                          <p className="text-xs text-slate-500">
                            A plataforma está pronta. Clique no botão <strong>"+ Novo Comerciante"</strong> no topo para adicionar o primeiro estabelecimento.
                          </p>
                          <button
                            type="button"
                            onClick={() => setShowCreateModal(true)}
                            className="py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition inline-flex items-center gap-1.5 shadow-sm shadow-indigo-200 cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Adicionar Primeiro Comerciante</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PLANS (100% Editável via Supabase saas_plans) */}
      {activeTab === 'plans' && (
        <SaasPlansManager
          plans={plans}
          onPlansUpdated={onPlansUpdated}
          onNotify={showToast}
        />
      )}

      {/* TAB 2.5: BIBLIOTECA DE MODELOS DE CUPÕES */}
      {activeTab === 'templates' && (
        <CouponTemplatesManager
          businesses={effectiveBusinesses}
          onBusinessUpdated={syncUpdatedBizLocally}
          onNotify={showToast}
        />
      )}

      {/* TAB 3: PLATFORM SETTINGS */}
      {activeTab === 'settings' && (
        <div className="space-y-6 max-w-2xl">
          {/* Branding: Logotipo Oficial da Plataforma */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-5">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-amber-500" strokeWidth={1.75} />
                  <span>Logotipo Oficial da Plataforma</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Aplicado automaticamente na página de Login (Mobile e PC), menu do painel e rodapé.
                </p>
              </div>
            </div>

            {/* Pré-visualização em Fundo Escuro */}
            <div className="space-y-2">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Pré-visualização em Fundo Escuro (Login)
              </span>
              <div className="relative overflow-hidden rounded-2xl bg-[#090B10] border border-slate-800 px-6 py-8 flex flex-col items-center justify-center gap-3 min-h-[140px]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-12 -right-12 w-40 h-40 rounded-full bg-amber-500/10 blur-2xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-12 -left-12 w-40 h-40 rounded-full bg-orange-500/10 blur-2xl"
                />
                <img
                  src={platformLogoUrl || BRAND_LOGO_URL}
                  alt={platformName || 'Logotipo da Plataforma'}
                  referrerPolicy="no-referrer"
                  className="relative z-10 max-h-20 max-w-[240px] w-auto h-auto object-contain"
                />
                <span className="relative z-10 text-[11px] text-slate-400">
                  {platformLogoUrl ? 'Logótipo personalizado ativo (Supabase Storage)' : 'A utilizar logótipo padrão da plataforma'}
                </span>
              </div>
            </div>

            {/* Botões de Upload & Restaurar Padrão */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <label
                className={`inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-bold transition min-h-[42px] cursor-pointer shadow-xs ${
                  uploadingPlatformLogo
                    ? 'bg-slate-200 text-slate-500 pointer-events-none'
                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
              >
                {uploadingPlatformLogo ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Upload className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                )}
                <span>{uploadingPlatformLogo ? 'A enviar para o Storage...' : 'Carregar Logótipo (PNG / WEBP / SVG)'}</span>
                <input
                  type="file"
                  accept=".png,.webp,.svg,.jpg,.jpeg,image/png,image/webp,image/svg+xml,image/jpeg"
                  onChange={handlePlatformLogoUpload}
                  disabled={uploadingPlatformLogo || removingPlatformLogo}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={handleRemovePlatformLogo}
                disabled={!platformLogoUrl || uploadingPlatformLogo || removingPlatformLogo}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-45 disabled:cursor-not-allowed transition min-h-[42px] cursor-pointer"
              >
                {removingPlatformLogo ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                )}
                <span>Remover / Restaurar Padrão</span>
              </button>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Recomendamos ficheiros <strong>PNG, WEBP ou SVG</strong> com fundo transparente. A imagem é otimizada automaticamente e guardada no bucket público <code className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-700 font-mono text-[10px]">media</code> do Supabase Storage (apenas a URL pública curta é guardada na base de dados).
            </p>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs">
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider border-b border-slate-100 pb-2">
                Parâmetros Globais do ReputaFlow
              </h2>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nome da Plataforma
                </label>
                <input
                  type="text"
                  value={platformName}
                  onChange={(e) => setPlatformName(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  E-mail de Suporte Geral
                </label>
                <input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-600" strokeWidth={1.75} />
                  <span>WhatsApp Oficial do Super Admin (com código do país)</span>
                </label>
                <input
                  type="text"
                  value={supportWhatsapp}
                  onChange={(e) => setSupportWhatsapp(e.target.value)}
                  placeholder="Ex: 351910000000"
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Utilizado nos botões de ativação de planos após teste de 7 dias e desbloqueio de modelos de cupões.
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Texto Padrão de Sugestão do Google
                </label>
                <textarea
                  rows={3}
                  value={defaultGoogleInstructions}
                  onChange={(e) => setDefaultGoogleInstructions(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Instrução neutra exibida para clientes 5 estrelas quando o comerciante não definir customizada.
                </span>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="py-2.5 px-5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs transition flex items-center gap-1.5 shadow-sm"
                >
                  <Save className="w-4 h-4" />
                  <span>Salvar Parâmetros Globais</span>
                </button>
              </div>
            </form>
          </div>

          {/* Change Admin Password Card */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 uppercase tracking-wider border-b border-slate-100 pb-2">
              <Lock className="w-4 h-4 text-indigo-600" />
              <span>Segurança: Alterar Senha do Administrador</span>
            </h2>
            <p className="text-xs text-slate-500">
              Como Administrador Geral, pode atualizar a sua senha de acesso ao painel aqui.
            </p>

            <form onSubmit={handleChangeAdminPassword} className="space-y-3">
              {adminPasswordStatus === 'success' && (
                <div className="p-3 bg-emerald-50 border border-emerald-100 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  <span>Senha de Administrador alterada com sucesso!</span>
                </div>
              )}
              {adminPasswordStatus === 'error' && (
                <div className="p-3 bg-rose-50 border border-rose-100 text-rose-800 rounded-xl text-xs font-semibold flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600 animate-pulse" />
                  <span>{adminPasswordError}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  placeholder="Nova senha de administrador (mínimo 6 caracteres)"
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  className="flex-1 text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                  required
                />
                <button
                  type="submit"
                  disabled={adminPasswordStatus === 'loading'}
                  className="py-2.5 px-5 bg-slate-900 hover:bg-black text-white font-bold rounded-xl text-xs transition whitespace-nowrap"
                >
                  {adminPasswordStatus === 'loading' ? 'A atualizar...' : 'Alterar Senha'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: NFC PLATES MANAGEMENT */}
      {activeTab === 'nfc' && (
        <NfcPlatesManagement
          businesses={effectiveBusinesses}
          onBusinessUpdated={syncUpdatedBizLocally}
        />
      )}

      {/* Modal: Criar Comerciante */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4">
            <h2 className="text-base font-bold text-slate-900">Criar Novo Comerciante</h2>

            {createError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreateBusiness} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nome do Estabelecimento *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Picanha na Brasa"
                  value={newBizName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewBizName(val);
                    if (!isSlugManuallyEdited) {
                      setNewBizSlug(slugify(val));
                    }
                  }}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Slug da URL *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="picanha-na-brasa"
                    value={newBizSlug}
                    onChange={(e) => {
                      setIsSlugManuallyEdited(true);
                      setNewBizSlug(slugify(e.target.value));
                    }}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Plano Atribuído
                  </label>
                  <select
                    value={newBizPlan}
                    onChange={(e) => setNewBizPlan(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.billingType === 'gratis_7d' ? 'Grátis 7d' : `${Number(p.priceEur || 0).toFixed(0)}€`})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Domínio Personalizado de Avaliação <span className="font-normal text-slate-400">(opcional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Ex: avalie.thesixbarber.com"
                  value={newBizCustomDomain}
                  onChange={(e) => setNewBizCustomDomain(e.target.value)}
                  onBlur={() => {
                    if (newBizCustomDomain.trim()) {
                      setNewBizCustomDomain(normalizeCustomDomain(newBizCustomDomain));
                    }
                  }}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                />
                <span className="block text-[10px] text-slate-400 mt-0.5">
                  Abre diretamente a página de avaliação deste comércio sem precisar de ?b=slug.
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    URL de Destino / Redirecionamento Personalizado{' '}
                    <span className="font-normal text-slate-400">(opcional)</span>
                  </label>
                  {newBizCustomRedirectUrl.trim() && (
                    <button
                      type="button"
                      onClick={() => setNewBizCustomRedirectUrl('')}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Limpar</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  placeholder="Ex: https://avalie.misternavalha.com ou qualquer link externo"
                  value={newBizCustomRedirectUrl}
                  onChange={(e) => {
                    setNewBizCustomRedirectUrl(e.target.value);
                    if (createError) setCreateError(null);
                  }}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                />
                <span className="block text-[10px] text-slate-400 mt-0.5 leading-relaxed">
                  Altere o destino desta placa quando quiser sem mudar o QR Code impresso. Se vazio, usa o domínio próprio da loja ou a página padrão de avaliação.
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="text"
                    placeholder="(11) 99999-8888"
                    value={newBizPhone}
                    onChange={(e) => setNewBizPhone(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Segmento / Categoria
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Restaurante, Clínica"
                    value={newBizCategory}
                    onChange={(e) => setNewBizCategory(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* CRM Access Credentials Section */}
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 space-y-2.5">
                <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Credenciais de Acesso ao CRM
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      E-mail de Login
                    </label>
                    <input
                      type="email"
                      placeholder="comercio@reputaflow.com"
                      value={newBizEmail}
                      onChange={(e) => setNewBizEmail(e.target.value)}
                      className="w-full text-xs p-2.5 bg-white rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                      Senha Inicial
                    </label>
                    <input
                      type="password"
                      placeholder="Padrão: reputa123"
                      value={newBizPassword}
                      onChange={(e) => setNewBizPassword(e.target.value)}
                      className="w-full text-xs p-2.5 bg-white rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Endereço Completo
                  </label>
                  <input
                    type="text"
                    placeholder="Rua, Número, Cidade"
                    value={newBizAddress}
                    onChange={(e) => setNewBizAddress(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Moeda Padrão
                  </label>
                  <select
                    value={newBizCurrency}
                    onChange={(e) => setNewBizCurrency(e.target.value as 'EUR' | 'BRL')}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="EUR">Euro (€)</option>
                    <option value="BRL">Real (R$)</option>
                  </select>
                </div>
              </div>

              {/* Logo Upload & URL Section */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Logótipo da Empresa (Upload ou URL)
                </label>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0 shadow-2xs">
                    {modalLogoPreview || newBizLogoUrl ? (
                      <img
                        src={modalLogoPreview || newBizLogoUrl}
                        alt="Preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-300" />
                    )}
                  </div>
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <label className="py-1.5 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-xl text-xs transition cursor-pointer inline-flex items-center gap-1.5 border border-indigo-100">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingModalLogo ? 'Enviando...' : 'Carregar Imagem'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleModalLogoUpload}
                          disabled={uploadingModalLogo}
                        />
                      </label>
                      {(modalLogoPreview || newBizLogoUrl) && (
                        <button
                          type="button"
                          onClick={() => {
                            setModalLogoPreview('');
                            setNewBizLogoUrl('');
                          }}
                          className="py-1.5 px-2 text-rose-600 hover:bg-rose-50 rounded-xl text-xs transition flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Remover</span>
                        </button>
                      )}
                    </div>
                    <input
                      type="url"
                      placeholder="Ou cole o link direto da imagem"
                      value={newBizLogoUrl}
                      onChange={(e) => {
                        setNewBizLogoUrl(e.target.value);
                        setModalLogoPreview(e.target.value);
                      }}
                      className="w-full text-xs p-2 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700">
                    Link Oficial do Google Review (opcional)
                  </label>
                  <span className="text-[10px] text-slate-400">Maps, g.page ou Place ID</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="url"
                    placeholder="Cole link do Maps (maps.app.goo.gl/...), g.page ou Place ID"
                    value={newBizGoogleUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewBizGoogleUrl(val);
                      if (val.trim()) {
                        const norm = normalizeGoogleReviewUrl(val.trim());
                        if (norm.isOptimized && norm.url !== val.trim() && norm.detectedType !== 'maps_generic') {
                          setNewBizGoogleUrl(norm.url);
                          showToast('Link do Google Reviews otimizado com sucesso!', 'success');
                        }
                      }
                    }}
                    onBlur={() => {
                      if (newBizGoogleUrl.trim()) {
                        const norm = normalizeGoogleReviewUrl(newBizGoogleUrl.trim());
                        if (norm.isOptimized && norm.url !== newBizGoogleUrl.trim() && norm.detectedType !== 'maps_generic') {
                          setNewBizGoogleUrl(norm.url);
                          showToast('Link do Google Reviews otimizado com sucesso!', 'success');
                        }
                      }
                    }}
                    className="flex-1 text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                  <button
                    type="button"
                    disabled={convertingAdminGoogleUrl || !newBizGoogleUrl.trim()}
                    onClick={handleConvertAdminGoogleUrl}
                    className="py-2.5 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-xl text-xs transition flex items-center gap-1.5 shrink-0 border border-indigo-200 disabled:opacity-50"
                    title="Converter link do Maps para formato oficial"
                  >
                    {convertingAdminGoogleUrl ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="w-3.5 h-3.5" />
                    )}
                    <span>Converter</span>
                  </button>
                </div>
                <span className="block text-[10px] text-slate-400">
                  Converte automaticamente para o formato oficial: <code className="text-indigo-600 font-mono">search.google.com/local/writereview?placeid=...</code>
                </span>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="py-2 px-4 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="py-2 px-5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-md transition disabled:opacity-50"
                >
                  {creating ? 'Criando...' : 'Criar Estabelecimento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border animate-fade-in ${
            toast.type === 'success'
              ? 'bg-slate-900 text-white border-emerald-500/40'
              : 'bg-rose-950 text-white border-rose-500/50'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          )}
          <span className="text-xs sm:text-sm font-medium">{toast.text}</span>
          <button
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-white ml-2 p-1 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {businessToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">
              Excluir Estabelecimento
            </h3>
            <p className="text-sm text-slate-600 mb-6 leading-relaxed">
              Tem certeza que deseja excluir o comércio{' '}
              <strong className="text-slate-900 font-semibold">"{businessToDelete.name}"</strong>?
              Esta ação removerá o comércio da plataforma.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setBusinessToDelete(null)}
                className="py-2.5 px-4 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDeleteBusiness}
                className="py-2.5 px-5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-sm shadow-md transition disabled:opacity-50 flex items-center gap-2"
              >
                {deleting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Excluindo...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    Sim, Excluir
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Business Modal */}
      {editingBusiness && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Edit2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Editar Estabelecimento</h3>
                  <p className="text-[11px] text-slate-400">ID: {editingBusiness.id} • Slug: {editingBusiness.slug}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingBusiness(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold mb-4 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEditBusiness} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nome do Estabelecimento *</label>
                  <input
                    type="text"
                    required
                    value={editBizName}
                    onChange={(e) => setEditBizName(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Slug *</label>
                  <input
                    type="text"
                    required
                    value={editBizSlug}
                    onChange={(e) => setEditBizSlug(e.target.value)}
                    onBlur={() => {
                      if (editBizSlug.trim()) setEditBizSlug(slugify(editBizSlug));
                    }}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Segmento</label>
                  <input
                    type="text"
                    value={editBizCategory}
                    onChange={(e) => setEditBizCategory(e.target.value)}
                    placeholder="Ex: Barbearia, Restaurante"
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    value={editBizPhone}
                    onChange={(e) => setEditBizPhone(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">E-mail</label>
                  <input
                    type="email"
                    value={editBizEmail}
                    onChange={(e) => setEditBizEmail(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Endereço</label>
                  <input
                    type="text"
                    value={editBizAddress}
                    onChange={(e) => setEditBizAddress(e.target.value)}
                    placeholder="Rua, Número, Cidade"
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Plano</label>
                  <select
                    value={editBizPlan}
                    onChange={(e) => setEditBizPlan(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Moeda</label>
                  <select
                    value={editBizCurrency}
                    onChange={(e) => setEditBizCurrency(e.target.value as 'EUR' | 'BRL')}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                  >
                    <option value="EUR">Euro (€)</option>
                    <option value="BRL">Real (R$)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Estado</label>
                  <select
                    value={editBizStatus}
                    onChange={(e) => setEditBizStatus(e.target.value as 'active' | 'suspended')}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                  >
                    <option value="active">Ativo</option>
                    <option value="suspended">Suspenso</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Link do Google Reviews / Maps</label>
                <input
                  type="url"
                  value={editBizGoogleUrl}
                  onChange={(e) => setEditBizGoogleUrl(e.target.value)}
                  placeholder="https://search.google.com/local/writereview?placeid=..."
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Domínio Personalizado de Avaliação <span className="font-normal text-slate-400">(opcional)</span>
                </label>
                <input
                  type="text"
                  value={editBizCustomDomain}
                  onChange={(e) => setEditBizCustomDomain(e.target.value)}
                  onBlur={() => {
                    if (editBizCustomDomain.trim()) {
                      setEditBizCustomDomain(normalizeCustomDomain(editBizCustomDomain));
                    }
                  }}
                  placeholder="Ex: avalie.thesixbarber.com"
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none font-mono"
                />
                <span className="block text-[10px] text-slate-400 mt-0.5">
                  Domínio configurado na Vercel para abrir diretamente a página de avaliação deste estabelecimento.
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    URL de Destino / Redirecionamento Personalizado{' '}
                    <span className="font-normal text-slate-400">(opcional)</span>
                  </label>
                  {editBizCustomRedirectUrl.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditBizCustomRedirectUrl('');
                        if (editError) setEditError(null);
                      }}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Limpar</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={editBizCustomRedirectUrl}
                  onChange={(e) => {
                    setEditBizCustomRedirectUrl(e.target.value);
                    if (editError) setEditError(null);
                  }}
                  placeholder="Ex: https://avalie.misternavalha.com ou qualquer link externo"
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none font-mono"
                />
                <span className="block text-[10px] text-slate-400 mt-0.5 leading-relaxed">
                  Altere o destino desta placa quando quiser sem mudar o QR Code impresso. Se vazio, usa o domínio próprio da loja ou a página padrão de avaliação.
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Logótipo da Loja (Supabase Storage ou URL)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={editBizLogoUrl}
                    onChange={(e) => setEditBizLogoUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                  <label
                    className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition cursor-pointer shrink-0 ${
                      uploadingEditLogo ? 'opacity-50 pointer-events-none' : ''
                    }`}
                  >
                    {uploadingEditLogo ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{uploadingEditLogo ? 'A enviar...' : 'Enviar'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleEditModalLogoUpload}
                      disabled={uploadingEditLogo}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditingBusiness(null)}
                  className="py-2.5 px-4 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="py-2.5 px-5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-md shadow-indigo-200 transition flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {savingEdit ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>A guardar...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>Guardar Alterações</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Alterar / Ativar Plano (1 clique para ativar & descongelar) */}
      {planChangeBiz && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Alterar / Ativar Plano</h3>
                <p className="text-xs text-slate-500 mt-0.5">{planChangeBiz.name}</p>
              </div>
              <button
                type="button"
                disabled={savingPlanChange}
                onClick={() => setPlanChangeBiz(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {plans.map((p) => {
                const isCurrent = planChangeBiz.planId === p.id;
                const isTrial = p.id === 'trial_7d' || p.billingType === 'gratis_7d';
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={savingPlanChange}
                    onClick={() => handleActivatePlanForBiz(planChangeBiz, p)}
                    className={`w-full text-left p-3.5 rounded-xl border transition flex items-center justify-between gap-3 cursor-pointer disabled:opacity-50 ${
                      isCurrent
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                        <span>{p.name}</span>
                        {isCurrent && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-900 text-white">
                            Atual
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {formatPlanBillingLabel(p.billingType)}
                        {p.durationDays ? ` · ${p.durationDays} dias` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-sm font-bold text-slate-900">
                        {isTrial ? 'Grátis' : `${Number(p.priceEur || 0).toFixed(0)}€`}
                      </div>
                      {!isTrial && p.priceBrl > 0 && (
                        <div className="text-[10px] text-slate-400">
                          R$ {Number(p.priceBrl).toFixed(0)}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={savingPlanChange}
                onClick={() => setPlanChangeBiz(null)}
                className="py-2 px-4 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Modal for Selected Business */}
      {qrModalBiz && (
        <QrCodeModal
          business={qrModalBiz}
          onClose={() => setQrModalBiz(null)}
          onOpenReviewPreview={() => {
            onImpersonateBusiness(qrModalBiz);
            setQrModalBiz(null);
          }}
        />
      )}
    </div>
  );
};
