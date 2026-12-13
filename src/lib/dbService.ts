import {
  Business,
  Review,
  Feedback,
  RecoveryCase,
  RecoveryCaseStatus,
  Customer,
  Interaction,
  Plan,
  PlanBillingType,
  PlatformSettings,
  CouponTemplate,
  CouponTemplateCategory,
  CouponBannerType,
  CouponAccessType,
  SubscriptionStatus
} from '../types/index.ts';
import { supabase, uploadImageToStorage } from './supabase.ts';
import { slugify, normalizeCustomDomain, normalizeRedirectUrl } from './urlHelper.ts';
import { fetchGlobalCloudData, pushGlobalCloudData } from './cloudSync.ts';
import {
  REGISTERED_BUSINESSES as INITIAL_BIZ,
  INITIAL_CUSTOMERS,
  INITIAL_REVIEWS,
  INITIAL_FEEDBACK,
  INITIAL_RECOVERY_CASES
} from './initialData.ts';

export const REGISTERED_BUSINESSES: Business[] = [...INITIAL_BIZ];

// ==========================================
// STRING & ID NORMALIZATION UTILS
// ==========================================
export function normalizeKey(str: string = ''): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function isMatchingBusiness(itemBizId: string | undefined, targetBizId: string | null): boolean {
  if (!targetBizId) return true;
  if (!itemBizId) return false;
  if (itemBizId === targetBizId) return true;
  const a = itemBizId.toLowerCase().trim();
  const b = targetBizId.toLowerCase().trim();
  if (a === b) return true;
  const aNorm = a.replace(/[^a-z0-9]/g, '').replace(/^biz/, '');
  const bNorm = b.replace(/[^a-z0-9]/g, '').replace(/^biz/, '');
  if (aNorm && bNorm && aNorm === bNorm) return true;
  return false;
}

const LOCAL_BUSINESSES_STORAGE_KEY = 'reputaflow_persisted_businesses_v1';
const LOCAL_DELETED_BUSINESSES_KEY = 'reputaflow_deleted_businesses_v1';

function readDeletedBusinessKeys(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(LOCAL_DELETED_BUSINESSES_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr.map((x) => String(x).toLowerCase().trim()).filter(Boolean));
    }
  } catch {}
  return new Set();
}

function markBusinessKeyDeleted(idOrSlugOrName: string) {
  if (typeof window === 'undefined' || !idOrSlugOrName) return;
  try {
    const set = readDeletedBusinessKeys();
    const raw = idOrSlugOrName.toLowerCase().trim();
    const norm = normalizeKey(idOrSlugOrName);
    if (raw) set.add(raw);
    if (norm) set.add(norm);
    localStorage.setItem(LOCAL_DELETED_BUSINESSES_KEY, JSON.stringify(Array.from(set)));
  } catch {}
}

function unmarkBusinessKeyDeleted(id: string, slug: string, name?: string) {
  if (typeof window === 'undefined') return;
  try {
    const set = readDeletedBusinessKeys();
    set.delete(id.toLowerCase().trim());
    set.delete(normalizeKey(id));
    if (slug) {
      set.delete(slug.toLowerCase().trim());
      set.delete(normalizeKey(slug));
    }
    if (name) {
      set.delete(name.toLowerCase().trim());
      set.delete(normalizeKey(name));
    }
    localStorage.setItem(LOCAL_DELETED_BUSINESSES_KEY, JSON.stringify(Array.from(set)));
  } catch {}
}

function readCachedBusinesses(): Business[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_BUSINESSES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((b) => b && b.id && b.name);
      }
    }
  } catch (e) {
    console.warn('[readCachedBusinesses notice]:', e);
  }
  return [];
}

function saveCachedBusinesses(list: Business[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_BUSINESSES_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {
    console.warn('[saveCachedBusinesses notice]:', e);
  }
}

function mergeBusinessLists(...lists: Business[][]): Business[] {
  const byCanonicalKey = new Map<string, Business>();

  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || !item.name) continue;
      const cleanId = String(item.id || '').trim();
      const cleanSlug = String(item.slug || slugify(item.name)).toLowerCase().trim();
      const cleanNameKey = normalizeKey(item.name);
      if (!cleanId) continue;

      // Match existing entry by ID, slug, or normalized name so local & DB records never duplicate
      let matchKey = cleanSlug || cleanNameKey || cleanId;
      for (const [k, v] of byCanonicalKey.entries()) {
        if (
          v.id === cleanId ||
          v.slug.toLowerCase() === cleanSlug ||
          normalizeKey(v.name) === cleanNameKey
        ) {
          matchKey = k;
          break;
        }
      }

      const existing = byCanonicalKey.get(matchKey);

      if (!existing) {
        byCanonicalKey.set(matchKey, { ...item, slug: cleanSlug || item.slug });
      } else {
        const existingTime = existing.updatedAt ? new Date(existing.updatedAt).getTime() : 0;
        const itemTime = item.updatedAt ? new Date(item.updatedAt).getTime() : 0;
        const winner = itemTime >= existingTime ? item : existing;
        const loser = itemTime >= existingTime ? existing : item;

        const merged: Business = {
          ...loser,
          ...winner,
          id: existing.id,
          name: winner.name || loser.name,
          slug: winner.slug || loser.slug,
          customDomain:
            winner.customDomain !== undefined
              ? normalizeCustomDomain(winner.customDomain) || undefined
              : normalizeCustomDomain(loser.customDomain) || undefined,
          customRedirectUrl:
            winner.customRedirectUrl !== undefined
              ? normalizeRedirectUrl(winner.customRedirectUrl).normalized || undefined
              : normalizeRedirectUrl(loser.customRedirectUrl).normalized || undefined,
          logoUrl: winner.logoUrl || loser.logoUrl || '',
          googleReviewUrl: winner.googleReviewUrl || loser.googleReviewUrl || '',
          phone: winner.phone || loser.phone || '',
          address: winner.address || loser.address || '',
          email: winner.email || loser.email || '',
          recoveryCouponEnabled:
            winner.recoveryCouponEnabled !== undefined
              ? winner.recoveryCouponEnabled
              : loser.recoveryCouponEnabled,
          recoveryCouponTitle:
            winner.recoveryCouponTitle !== undefined
              ? winner.recoveryCouponTitle
              : loser.recoveryCouponTitle,
          recoveryCouponOffer:
            winner.recoveryCouponOffer !== undefined
              ? winner.recoveryCouponOffer
              : loser.recoveryCouponOffer,
          recoveryCouponCode:
            winner.recoveryCouponCode !== undefined
              ? winner.recoveryCouponCode
              : loser.recoveryCouponCode,
          recoveryCouponValidityDays:
            winner.recoveryCouponValidityDays !== undefined
              ? winner.recoveryCouponValidityDays
              : loser.recoveryCouponValidityDays,
          recoveryCouponRules:
            winner.recoveryCouponRules !== undefined
              ? winner.recoveryCouponRules
              : loser.recoveryCouponRules,
          recoveryBannerUrl:
            winner.recoveryBannerUrl !== undefined
              ? winner.recoveryBannerUrl
              : loser.recoveryBannerUrl,
          recoveryBannerType:
            winner.recoveryBannerType !== undefined
              ? winner.recoveryBannerType
              : loser.recoveryBannerType,
          subscriptionStatus:
            winner.subscriptionStatus !== undefined
              ? winner.subscriptionStatus
              : loser.subscriptionStatus,
          trialEndsAt:
            winner.trialEndsAt !== undefined
              ? winner.trialEndsAt
              : loser.trialEndsAt,
          unlockedTemplateIds:
            winner.unlockedTemplateIds !== undefined
              ? winner.unlockedTemplateIds
              : loser.unlockedTemplateIds
        };
        byCanonicalKey.set(matchKey, merged);
      }
    }
  }

  return Array.from(byCanonicalKey.values());
}

// In-memory runtime state initialized from localStorage + baseline fallback
let runtimeBusinesses: Business[] = mergeBusinessLists(readCachedBusinesses(), [...INITIAL_BIZ]);
let runtimeReviews: Review[] = [...INITIAL_REVIEWS];
let runtimeFeedback: Feedback[] = [...INITIAL_FEEDBACK];
let runtimeRecoveryCases: RecoveryCase[] = [...INITIAL_RECOVERY_CASES];
let runtimeCustomers: Customer[] = [...INITIAL_CUSTOMERS];

export function notifyDataChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('reputaflow_live_sync'));
  }
}

// ==========================================
// IMAGE UPLOAD SERVICE (SUPABASE STORAGE ONLY)
// ==========================================
export async function uploadImage(
  file: File,
  businessId?: string,
  businessSlug?: string
): Promise<string> {
  const publicUrl = await uploadImageToStorage(file, 'logos', {
    businessSlug: businessSlug || businessId || 'merchant',
    maxWidth: 600,
    quality: 0.82
  });

  if (businessId && businessId !== 'biz' && businessId !== 'new_biz') {
    try {
      await updateBusiness(businessId, { logoUrl: publicUrl });
    } catch {}
  }

  notifyDataChanged();
  return publicUrl;
}

// ==========================================
// BUSINESSES / MERCHANTS SERVICE
// ==========================================
export function mapBusinessRow(row: any): Business {
  const cleanDomain = normalizeCustomDomain(row.custom_domain || row.customDomain);
  const cleanRedirect = normalizeRedirectUrl(row.custom_redirect_url || row.customRedirectUrl);
  return {
    id: String(row.id || ''),
    name: String(row.name || row.business_name || row.title || ''),
    slug: String(row.slug || normalizeKey(row.name || String(row.id || ''))),
    customDomain: cleanDomain || undefined,
    customRedirectUrl: cleanRedirect.valid && cleanRedirect.normalized ? cleanRedirect.normalized : undefined,
    category: row.category || 'Comércio & Serviços',
    address: row.address || '',
    phone: row.phone || row.whatsapp || '',
    email: row.email || '',
    googleReviewUrl: row.google_review_url || row.googleReviewUrl || row.google_url || '',
    logoUrl: row.logo_url || row.logoUrl || '',
    bannerUrl: row.banner_url || row.bannerUrl || '',
    minRatingForGoogle: Number(row.min_rating_for_google ?? row.minRatingForGoogle ?? 4),
    qrThemeColor: row.qr_theme_color || row.qrThemeColor || '#4f46e5',
    activePlan: row.active_plan || row.activePlan || row.plan_id || 'pro',
    planId: row.plan_id || row.planId || 'plan_pro',
    ownerId: row.owner_id || row.ownerId || row.tenant_id || '',
    currency: (row.currency as 'EUR' | 'BRL') || 'EUR',
    status: (row.status as any) || (row.is_active === false ? 'suspended' : 'active'),
    subscriptionStatus:
      row.subscription_status === 'trial' ||
      row.subscription_status === 'active' ||
      row.subscription_status === 'frozen'
        ? (row.subscription_status as SubscriptionStatus)
        : row.subscriptionStatus === 'trial' ||
          row.subscriptionStatus === 'active' ||
          row.subscriptionStatus === 'frozen'
        ? (row.subscriptionStatus as SubscriptionStatus)
        : 'active',
    trialEndsAt:
      row.trial_ends_at !== undefined
        ? row.trial_ends_at
        : row.trialEndsAt !== undefined
        ? row.trialEndsAt
        : null,
    unlockedTemplateIds: Array.isArray(row.unlocked_template_ids)
      ? row.unlocked_template_ids.map(String)
      : Array.isArray(row.unlockedTemplateIds)
      ? row.unlockedTemplateIds.map(String)
      : [],
    password: row.password || 'reputa123',
    recoveryCouponEnabled:
      row.recovery_coupon_enabled !== undefined && row.recovery_coupon_enabled !== null
        ? row.recovery_coupon_enabled === true ||
          row.recovery_coupon_enabled === 'true' ||
          row.recovery_coupon_enabled === 1 ||
          row.recovery_coupon_enabled === '1'
        : row.recoveryCouponEnabled !== undefined
        ? Boolean(row.recoveryCouponEnabled)
        : undefined,
    recoveryCouponTitle:
      row.recovery_coupon_title !== undefined
        ? (row.recovery_coupon_title || '')
        : row.recoveryCouponTitle,
    recoveryCouponOffer:
      row.recovery_coupon_offer !== undefined
        ? (row.recovery_coupon_offer || '')
        : row.recoveryCouponOffer,
    recoveryCouponCode:
      row.recovery_coupon_code !== undefined
        ? (row.recovery_coupon_code || '')
        : row.recoveryCouponCode,
    recoveryCouponValidityDays:
      row.recovery_coupon_validity_days !== undefined && row.recovery_coupon_validity_days !== null
        ? Number(row.recovery_coupon_validity_days)
        : row.recoveryCouponValidityDays !== undefined
        ? Number(row.recoveryCouponValidityDays)
        : undefined,
    recoveryCouponRules:
      row.recovery_coupon_rules !== undefined
        ? (row.recovery_coupon_rules || '')
        : row.recoveryCouponRules,
    recoveryBannerUrl:
      row.recovery_banner_url !== undefined
        ? (row.recovery_banner_url || '')
        : row.recoveryBannerUrl,
    recoveryBannerType:
      row.recovery_banner_type === 'thin' ||
      row.recovery_banner_type === 'wide' ||
      row.recovery_banner_type === 'vertical'
        ? row.recovery_banner_type
        : row.recoveryBannerType === 'thin' ||
          row.recoveryBannerType === 'wide' ||
          row.recoveryBannerType === 'vertical'
        ? row.recoveryBannerType
        : undefined,
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || row.updatedAt || row.created_at || row.createdAt || new Date().toISOString()
  };
}

// Adaptive Supabase insert helper that automatically strips unsupported columns or non-UUID keys
async function insertBusinessToSupabaseAdaptive(tableName: string, basePayload: Record<string, any>): Promise<boolean> {
  let currentPayload = { ...basePayload };

  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      const { error } = await supabase.from(tableName).insert([currentPayload]);
      if (!error) {
        return true;
      }

      const msg = error.message || '';
      const code = error.code || '';

      // If table does not exist at all, stop trying this table
      if (code === '42P01' || (msg.includes('relation') && msg.includes('does not exist'))) {
        return false;
      }

      // If duplicate key (already exists), treat as success
      if (code === '23505' || msg.includes('duplicate key')) {
        return true;
      }

      // Check if error is about a missing column in schema cache (PGRST204 or 42703)
      const colMatch =
        msg.match(/Could not find the '([^']+)' column/i) ||
        msg.match(/column "([^"]+)" of relation/i) ||
        msg.match(/column '([^']+)'/i);

      if (colMatch && colMatch[1] && colMatch[1] in currentPayload) {
        delete currentPayload[colMatch[1]];
        continue;
      }

      // Check if error is UUID syntax (22P02) or Foreign Key constraint (23503)
      if (code === '22P02' || code === '23503' || msg.includes('uuid') || msg.includes('foreign key')) {
        if ('owner_id' in currentPayload) {
          delete currentPayload.owner_id;
          continue;
        }
        if ('tenant_id' in currentPayload) {
          delete currentPayload.tenant_id;
          continue;
        }
        if ('id' in currentPayload && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(currentPayload.id))) {
          delete currentPayload.id;
          continue;
        }
      }

      // Progressive fallback to minimal columns if other schema error occurred
      if (attempt === 4) {
        currentPayload = {
          name: basePayload.name,
          slug: basePayload.slug,
          phone: basePayload.phone,
          email: basePayload.email,
          google_review_url: basePayload.google_review_url,
          logo_url: basePayload.logo_url,
          status: basePayload.status
        };
        continue;
      }
      if (attempt === 5) {
        currentPayload = {
          name: basePayload.name,
          slug: basePayload.slug
        };
        continue;
      }

      break;
    } catch {
      break;
    }
  }
  return false;
}

// Helper for safe isolated Supabase realtime subscriptions
function createSafeTableSubscription(tableName: string, onUpdate: () => void): () => void {
  const channelName = `rt_${tableName}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  let channel: any = null;

  try {
    channel = supabase
      .channel(channelName)
      .on('postgres_changes', { event: '*', schema: 'public', table: tableName }, () => {
        onUpdate();
      })
      .subscribe();
  } catch (err) {
    console.warn(`[Supabase Realtime Channel init on ${tableName}]:`, err);
  }

  return () => {
    if (channel) {
      try {
        supabase.removeChannel(channel);
      } catch {}
    }
  };
}

export function subscribeBusinesses(callback: (businesses: Business[]) => void) {
  let isSubscribed = true;

  // Emit initial state while live Supabase fetch runs
  const initialMerged = mergeBusinessLists(readCachedBusinesses(), runtimeBusinesses, [...INITIAL_BIZ]);
  runtimeBusinesses = initialMerged;
  callback(runtimeBusinesses);

  const fetchMerchants = async () => {
    const cachedLocal = readCachedBusinesses();

    // 1. PRIMARY SINGLE SOURCE OF TRUTH: SUPABASE (No owner_id filter, no local deleted filter)
    try {
      const { data: supaRows, error: supaErr } = await supabase
        .from('businesses')
        .select('*')
        .order('created_at', { ascending: false });

      if (!supaErr && Array.isArray(supaRows) && supaRows.length > 0) {
        const supaMapped = supaRows
          .map(mapBusinessRow)
          .filter((b) => Boolean(b && b.id && b.name));

        // Unmark any live Supabase business from stale local deleted keys
        supaMapped.forEach((sb) => {
          unmarkBusinessKeyDeleted(sb.id, sb.slug, sb.name);
        });

        // If local browser had richer fields for any existing merchant in Supabase (or SBK BARBERSHOP), merge and sync up to Supabase
        const enrichedList = supaMapped.map((sb) => {
          const localMatch = cachedLocal.find(
            (lb) =>
              lb.id === sb.id ||
              (lb.slug && lb.slug.toLowerCase() === sb.slug.toLowerCase()) ||
              normalizeKey(lb.name) === normalizeKey(sb.name)
          );
          if (!localMatch) return sb;

          const needsPatch =
            (localMatch.googleReviewUrl && !sb.googleReviewUrl) ||
            (localMatch.phone && !sb.phone) ||
            (localMatch.address && !sb.address) ||
            (localMatch.logoUrl && !sb.logoUrl);

          const mergedBiz: Business = {
            ...sb,
            logoUrl: sb.logoUrl || localMatch.logoUrl || '',
            googleReviewUrl: sb.googleReviewUrl || localMatch.googleReviewUrl || '',
            phone: sb.phone || localMatch.phone || '',
            address: sb.address || localMatch.address || '',
            email: sb.email || localMatch.email || '',
            recoveryCouponEnabled:
              sb.recoveryCouponEnabled !== undefined
                ? sb.recoveryCouponEnabled
                : localMatch.recoveryCouponEnabled,
            recoveryCouponTitle:
              sb.recoveryCouponTitle !== undefined
                ? sb.recoveryCouponTitle
                : localMatch.recoveryCouponTitle,
            recoveryCouponOffer:
              sb.recoveryCouponOffer !== undefined
                ? sb.recoveryCouponOffer
                : localMatch.recoveryCouponOffer,
            recoveryCouponCode:
              sb.recoveryCouponCode !== undefined
                ? sb.recoveryCouponCode
                : localMatch.recoveryCouponCode,
            recoveryCouponValidityDays:
              sb.recoveryCouponValidityDays !== undefined
                ? sb.recoveryCouponValidityDays
                : localMatch.recoveryCouponValidityDays,
            recoveryCouponRules:
              sb.recoveryCouponRules !== undefined
                ? sb.recoveryCouponRules
                : localMatch.recoveryCouponRules,
            recoveryBannerUrl:
              sb.recoveryBannerUrl !== undefined
                ? sb.recoveryBannerUrl
                : localMatch.recoveryBannerUrl,
            recoveryBannerType:
              sb.recoveryBannerType !== undefined
                ? sb.recoveryBannerType
                : localMatch.recoveryBannerType
          };

          if (needsPatch) {
            supabase
              .from('businesses')
              .update({
                logo_url: mergedBiz.logoUrl || null,
                google_review_url: mergedBiz.googleReviewUrl || null,
                phone: mergedBiz.phone || '',
                address: mergedBiz.address || '',
                email: mergedBiz.email || '',
                updated_at: new Date().toISOString()
              })
              .eq('id', sb.id)
              .then(() => {});
          }

          return mergedBiz;
        });

        const dedupedTruth = mergeBusinessLists(enrichedList);
        runtimeBusinesses = dedupedTruth;
        saveCachedBusinesses(dedupedTruth);

        if (isSubscribed) {
          callback(runtimeBusinesses);
        }
        return;
      }
    } catch (supaErr) {
      console.warn('[subscribeBusinesses Supabase primary check]:', supaErr);
    }

    // 2. FALLBACK IF SUPABASE IS OFFLINE: Server API + CloudSync
    let apiBusinesses: Business[] = [];
    let cloudBusinesses: Business[] = [];

    try {
      const apiRes = await fetch('/api/businesses', { cache: 'no-store' }).catch(() => null);
      const contentType = apiRes?.headers?.get('content-type') || '';
      if (apiRes && apiRes.ok && contentType.includes('application/json')) {
        const apiData = await apiRes.json();
        if (Array.isArray(apiData)) {
          apiBusinesses = apiData.map(mapBusinessRow);
        }
      }
    } catch {}

    try {
      const cloudData = await fetchGlobalCloudData();
      if (cloudData && Array.isArray(cloudData.businesses) && cloudData.businesses.length > 0) {
        cloudBusinesses = cloudData.businesses.map(mapBusinessRow);
      }
    } catch {}

    const fallbackMerged = mergeBusinessLists(
      apiBusinesses,
      cloudBusinesses,
      cachedLocal,
      [...INITIAL_BIZ]
    );
    runtimeBusinesses = fallbackMerged;
    saveCachedBusinesses(fallbackMerged);
    if (isSubscribed) {
      callback(runtimeBusinesses);
    }
  };

  fetchMerchants();

  const unsubscribeRealtime = createSafeTableSubscription('businesses', fetchMerchants);
  const interval = setInterval(fetchMerchants, 4000);

  const handleCustomEvent = () => {
    fetchMerchants();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('reputaflow_live_sync', handleCustomEvent);
    window.addEventListener('reputaflow_businesses_updated', handleCustomEvent);
  }

  return () => {
    isSubscribed = false;
    unsubscribeRealtime();
    clearInterval(interval);
    if (typeof window !== 'undefined') {
      window.removeEventListener('reputaflow_live_sync', handleCustomEvent);
      window.removeEventListener('reputaflow_businesses_updated', handleCustomEvent);
    }
  };
}

export async function getBusinessBySlug(slug: string): Promise<Business | null> {
  const clean = slug ? slug.trim() : '';
  const normSlug = normalizeKey(clean);
  if (!normSlug) return null;

  // 1. PRIMARY SINGLE SOURCE OF TRUTH: SUPABASE (Fresh query with no-store)
  try {
    const { data, error } = await supabase.from('businesses').select('*');
    if (!error && Array.isArray(data) && data.length > 0) {
      const mappedList = data.map(mapBusinessRow);
      const match = mappedList.find(
        (b) =>
          normalizeKey(b.slug) === normSlug ||
          normalizeKey(b.id) === normSlug ||
          normalizeKey(b.ownerId || '') === normSlug ||
          normalizeKey(b.name) === normSlug
      );
      if (match) {
        runtimeBusinesses = mergeBusinessLists(mappedList);
        saveCachedBusinesses(runtimeBusinesses);
        return match;
      }
    }
  } catch {}

  // 2. Fallback: Server REST API (/api/businesses/:slug)
  try {
    const apiRes = await fetch(`/api/businesses/${encodeURIComponent(clean)}?_v=${Date.now()}`, {
      cache: 'no-store'
    }).catch(() => null);
    const contentType = apiRes?.headers?.get('content-type') || '';
    if (apiRes && apiRes.ok && contentType.includes('application/json')) {
      const apiBiz = await apiRes.json();
      if (apiBiz && apiBiz.id) {
        const mapped = mapBusinessRow(apiBiz);
        return mapped;
      }
    }
  } catch {}

  // 3. Fallback: Global Cloud Sync
  try {
    const cloudData = await fetchGlobalCloudData(true);
    if (cloudData && Array.isArray(cloudData.businesses)) {
      const cloudMatch = cloudData.businesses
        .map(mapBusinessRow)
        .find(
          (b) =>
            normalizeKey(b.slug) === normSlug ||
            normalizeKey(b.id) === normSlug ||
            normalizeKey(b.ownerId || '') === normSlug ||
            normalizeKey(b.name) === normSlug
        );
      if (cloudMatch) {
        return cloudMatch;
      }
    }
  } catch {}

  // 4. Fallback: Local runtime state
  const mergedLocal = mergeBusinessLists(runtimeBusinesses, readCachedBusinesses(), [...INITIAL_BIZ]);
  const localMatch = mergedLocal.find(
    (b) =>
      normalizeKey(b.slug) === normSlug ||
      normalizeKey(b.id) === normSlug ||
      normalizeKey(b.ownerId || '') === normSlug ||
      normalizeKey(b.name) === normSlug
  );
  return localMatch || null;
}

export async function getBusinessByCustomDomain(hostname: string): Promise<Business | null> {
  const cleanHost = normalizeCustomDomain(hostname);
  if (!cleanHost) return null;

  // 1. PRIMARY SINGLE SOURCE OF TRUTH: SUPABASE (custom_domain = hostname)
  try {
    const { data: exactRows, error: exactErr } = await supabase
      .from('businesses')
      .select('*')
      .ilike('custom_domain', cleanHost);

    if (!exactErr && Array.isArray(exactRows) && exactRows.length > 0) {
      const mapped = mapBusinessRow(exactRows[0]);
      return mapped;
    }

    // Fallback scan over all rows in case stored domain includes protocol/www/slash
    const { data: allRows, error: allErr } = await supabase.from('businesses').select('*');
    if (!allErr && Array.isArray(allRows) && allRows.length > 0) {
      const mappedList = allRows.map(mapBusinessRow);
      const matched = mappedList.find(
        (b) => b.customDomain && normalizeCustomDomain(b.customDomain) === cleanHost
      );
      if (matched) {
        runtimeBusinesses = mergeBusinessLists(mappedList);
        saveCachedBusinesses(runtimeBusinesses);
        return matched;
      }
    }
  } catch (err) {
    console.warn('[getBusinessByCustomDomain Supabase warning]:', err);
  }

  // 2. Fallback: Server REST API
  try {
    const apiRes = await fetch(`/api/businesses?_v=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
    const contentType = apiRes?.headers?.get('content-type') || '';
    if (apiRes && apiRes.ok && contentType.includes('application/json')) {
      const apiData = await apiRes.json();
      if (Array.isArray(apiData)) {
        const matched = apiData
          .map(mapBusinessRow)
          .find((b) => b.customDomain && normalizeCustomDomain(b.customDomain) === cleanHost);
        if (matched) return matched;
      }
    }
  } catch {}

  // 3. Fallback: Global Cloud Sync + Local cache
  try {
    const cloudData = await fetchGlobalCloudData(true);
    if (cloudData && Array.isArray(cloudData.businesses)) {
      const matched = cloudData.businesses
        .map(mapBusinessRow)
        .find((b) => b.customDomain && normalizeCustomDomain(b.customDomain) === cleanHost);
      if (matched) return matched;
    }
  } catch {}

  const mergedLocal = mergeBusinessLists(runtimeBusinesses, readCachedBusinesses(), [...INITIAL_BIZ]);
  const localMatch = mergedLocal.find(
    (b) => b.customDomain && normalizeCustomDomain(b.customDomain) === cleanHost
  );
  return localMatch || null;
}

export async function getBusinessById(id: string): Promise<Business | null> {
  return getBusinessBySlug(id);
}

/**
 * Fetches a single business row directly from Supabase by primary key `id` with no-store,
 * guaranteeing fresh recovery campaign settings right before showing the coupon.
 */
export async function getFreshBusinessById(id: string): Promise<Business | null> {
  const cleanId = String(id || '').trim();
  if (!cleanId) return null;

  try {
    const { data, error } = await supabase
      .from('businesses')
      .select('*')
      .eq('id', cleanId)
      .maybeSingle();

    if (!error && data) {
      const mapped = mapBusinessRow(data);
      const cachedLocal = readCachedBusinesses().find((b) => b.id === mapped.id);
      const merged: Business = {
        ...mapped,
        recoveryCouponEnabled:
          mapped.recoveryCouponEnabled !== undefined
            ? mapped.recoveryCouponEnabled
            : cachedLocal?.recoveryCouponEnabled,
        recoveryCouponTitle:
          mapped.recoveryCouponTitle !== undefined
            ? mapped.recoveryCouponTitle
            : cachedLocal?.recoveryCouponTitle,
        recoveryCouponOffer:
          mapped.recoveryCouponOffer !== undefined
            ? mapped.recoveryCouponOffer
            : cachedLocal?.recoveryCouponOffer,
        recoveryCouponCode:
          mapped.recoveryCouponCode !== undefined
            ? mapped.recoveryCouponCode
            : cachedLocal?.recoveryCouponCode,
        recoveryCouponValidityDays:
          mapped.recoveryCouponValidityDays !== undefined
            ? mapped.recoveryCouponValidityDays
            : cachedLocal?.recoveryCouponValidityDays,
        recoveryCouponRules:
          mapped.recoveryCouponRules !== undefined
            ? mapped.recoveryCouponRules
            : cachedLocal?.recoveryCouponRules,
        recoveryBannerUrl:
          mapped.recoveryBannerUrl !== undefined
            ? mapped.recoveryBannerUrl
            : cachedLocal?.recoveryBannerUrl,
        recoveryBannerType:
          mapped.recoveryBannerType !== undefined
            ? mapped.recoveryBannerType
            : cachedLocal?.recoveryBannerType
      };
      return merged;
    }
  } catch (err) {
    console.warn('[getFreshBusinessById warning]:', err);
  }

  return getBusinessBySlug(cleanId);
}

export function getLocalBusinesses(): Business[] {
  runtimeBusinesses = mergeBusinessLists(readCachedBusinesses(), runtimeBusinesses, [...INITIAL_BIZ]);
  return runtimeBusinesses;
}

export async function addBusiness(data: Omit<Business, 'id' | 'createdAt' | 'updatedAt'>): Promise<Business> {
  const id = `biz_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();

  // 1. Generate clean, valid slug using slugify
  let baseSlug = slugify(data.slug || data.name);
  if (!baseSlug) {
    baseSlug = `comercio-${Date.now().toString(36)}`;
  }

  // 2. Ensure unique slug against registered/runtime businesses
  const currentAll = mergeBusinessLists(readCachedBusinesses(), runtimeBusinesses, [...INITIAL_BIZ]);
  let uniqueSlug = baseSlug;
  let counter = 2;
  while (currentAll.some((b) => b.slug.toLowerCase() === uniqueSlug.toLowerCase() && b.id !== id)) {
    uniqueSlug = `${baseSlug}-${counter}`;
    counter++;
  }

  // 3. Set valid ownerId / tenant_id
  const ownerId =
    data.ownerId && data.ownerId.trim()
      ? data.ownerId.trim()
      : `owner_${uniqueSlug}_${Date.now().toString(36).slice(-4)}`;

  const cleanCustomDomain = normalizeCustomDomain(data.customDomain);
  const cleanRedirectCheck = normalizeRedirectUrl(data.customRedirectUrl);
  const cleanCustomRedirectUrl = cleanRedirectCheck.valid ? cleanRedirectCheck.normalized : '';

  const newBiz: Business = {
    ...data,
    id,
    slug: uniqueSlug,
    customDomain: cleanCustomDomain || undefined,
    customRedirectUrl: cleanCustomRedirectUrl || undefined,
    category: data.category || 'Comércio & Serviços',
    phone: data.phone || '',
    email: data.email || `${uniqueSlug}@reputaflow.com`,
    address: data.address || '',
    googleReviewUrl: data.googleReviewUrl || '',
    logoUrl: data.logoUrl || '',
    bannerUrl: data.bannerUrl || '',
    minRatingForGoogle: data.minRatingForGoogle || 4,
    qrThemeColor: data.qrThemeColor || '#4f46e5',
    activePlan: data.activePlan || data.planId || 'pro',
    planId: data.planId || 'plan_pro',
    ownerId,
    currency: data.currency || 'EUR',
    status: data.status || 'active',
    subscriptionStatus: data.subscriptionStatus || (data.planId === 'trial_7d' ? 'trial' : 'active'),
    trialEndsAt:
      data.trialEndsAt !== undefined
        ? data.trialEndsAt
        : data.planId === 'trial_7d'
        ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
        : null,
    unlockedTemplateIds: Array.isArray(data.unlockedTemplateIds) ? data.unlockedTemplateIds : [],
    password: data.password || 'reputa123',
    createdAt: now,
    updatedAt: now
  };

  // 4. Garantir explicitamente que o novo estabelecimento inicia ZERADO (0 avaliações, 0 casos de recuperação, 0 clientes)
  runtimeReviews = runtimeReviews.filter(
    (r) => !isMatchingBusiness(r.businessId, id) && !isMatchingBusiness(r.businessId, uniqueSlug)
  );
  runtimeRecoveryCases = runtimeRecoveryCases.filter(
    (c) => !isMatchingBusiness(c.businessId, id) && !isMatchingBusiness(c.businessId, uniqueSlug)
  );
  runtimeFeedback = runtimeFeedback.filter(
    (f) => !isMatchingBusiness(f.businessId, id) && !isMatchingBusiness(f.businessId, uniqueSlug)
  );
  runtimeCustomers = runtimeCustomers.filter(
    (c) => !isMatchingBusiness(c.businessId, id) && !isMatchingBusiness(c.businessId, uniqueSlug)
  );

  // IMMEDIATELY persist to localStorage and update runtime state BEFORE async calls
  // so even if the user refreshes immediately, the business NEVER disappears!
  unmarkBusinessKeyDeleted(id, uniqueSlug, newBiz.name);
  runtimeBusinesses = [
    newBiz,
    ...currentAll.filter(
      (b) =>
        b.id !== id &&
        b.slug.toLowerCase() !== uniqueSlug.toLowerCase() &&
        normalizeKey(b.name) !== normalizeKey(newBiz.name)
    )
  ];
  saveCachedBusinesses(runtimeBusinesses);
  pushGlobalCloudData({ businesses: runtimeBusinesses }).catch(() => {});
  notifyDataChanged();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('reputaflow_businesses_updated'));
  }

  // 5. VINCULAÇÃO AUTOMÁTICA A UMA ÚNICA PLACA NUMERADA (Sem criar placas duplicadas por slug)
  const directRedirectUrl = `/r/${encodeURIComponent(uniqueSlug)}`;
  try {
    if (typeof window !== 'undefined') {
      const rawPlates = localStorage.getItem('reputaflow_nfc_plates_cache');
      const localPlates: any[] = rawPlates ? JSON.parse(rawPlates) : [];
      if (Array.isArray(localPlates)) {
        // Keep only numbered plates and check if this business already has a plate assigned
        const numberedOnly = localPlates.filter(
          (p: any) => p && p.id && /^\d+$/.test(String(p.id).replace(/^#|^QRC/i, ''))
        );
        const alreadyAssigned = numberedOnly.some(
          (p: any) =>
            p.status === 'active' &&
            (p.merchant_id === id ||
              (p.merchant_slug && p.merchant_slug.toLowerCase() === uniqueSlug.toLowerCase()))
        );

        if (!alreadyAssigned) {
          const freeIdx = numberedOnly.findIndex((p: any) => p.status !== 'active');
          if (freeIdx >= 0) {
            numberedOnly[freeIdx] = {
              ...numberedOnly[freeIdx],
              status: 'active',
              merchant_id: id,
              redirect_url: directRedirectUrl,
              merchant_name: newBiz.name,
              merchant_slug: uniqueSlug,
              merchant_logo_url: newBiz.logoUrl || undefined,
              updated_at: now
            };
          } else {
            let maxNum = 5;
            numberedOnly.forEach((p: any) => {
              const n = parseInt(String(p.id).replace(/\D/g, ''), 10);
              if (!isNaN(n) && n > maxNum) maxNum = n;
            });
            const nextId = String(maxNum + 1).padStart(3, '0');
            numberedOnly.push({
              id: nextId,
              status: 'active',
              merchant_id: id,
              redirect_url: directRedirectUrl,
              merchant_name: newBiz.name,
              merchant_slug: uniqueSlug,
              merchant_logo_url: newBiz.logoUrl || undefined,
              scan_count: 0,
              created_at: now,
              updated_at: now
            });
          }
          localStorage.setItem('reputaflow_nfc_plates_cache', JSON.stringify(numberedOnly));
        }
      }
    }
  } catch {}

  // 6. Primary persistence: Backend Server REST API (writes to PostgreSQL Cloud SQL & data/db.json)
  try {
    const apiRes = await fetch('/api/businesses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newBiz)
    });
    const contentType = apiRes.headers.get('content-type') || '';
    if (apiRes.ok && contentType.includes('application/json')) {
      const savedOnServer = await apiRes.json();
      if (savedOnServer && savedOnServer.id) {
        const mappedServer = mapBusinessRow(savedOnServer);
        runtimeBusinesses = runtimeBusinesses.map((b) =>
          b.id === id ? { ...newBiz, ...mappedServer, id: newBiz.id } : b
        );
        saveCachedBusinesses(runtimeBusinesses);
      }
    }
  } catch (apiErr) {
    console.warn('[Server API /api/businesses network warning]:', apiErr);
  }

  // 7. Secondary persistence: Adaptive Supabase insert across 'businesses', 'tenants', 'establishments'
  const payload: Record<string, any> = {
    id,
    name: newBiz.name,
    slug: newBiz.slug,
    custom_domain: cleanCustomDomain || null,
    custom_redirect_url: cleanCustomRedirectUrl || null,
    category: newBiz.category,
    address: newBiz.address || '',
    phone: newBiz.phone || '',
    email: newBiz.email || '',
    google_review_url: newBiz.googleReviewUrl || null,
    logo_url: newBiz.logoUrl || null,
    status: newBiz.status,
    subscription_status: newBiz.subscriptionStatus || 'active',
    trial_ends_at: newBiz.trialEndsAt || null,
    unlocked_template_ids: newBiz.unlockedTemplateIds || [],
    plan_id: newBiz.planId,
    owner_id: newBiz.ownerId,
    currency: newBiz.currency,
    created_at: now,
    updated_at: now
  };

  try {
    await insertBusinessToSupabaseAdaptive('businesses', payload);
  } catch (err: any) {
    console.warn('[Supabase addBusiness caught]:', err);
  }

  notifyDataChanged();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('reputaflow_businesses_updated'));
    window.dispatchEvent(new CustomEvent('reputaflow_nfc_sync'));
  }

  return newBiz;
}

export const createBusiness = addBusiness;

export async function updateBusiness(id: string, data: Partial<Business>): Promise<Business | null> {
  const cleanId = String(id || '').trim();
  const currentAll = mergeBusinessLists(readCachedBusinesses(), runtimeBusinesses, [...INITIAL_BIZ]);
  const existing = currentAll.find((b) => b.id === cleanId);
  const establishmentId = existing?.id || cleanId;
  const existingSlug = existing?.slug || '';
  const now = new Date().toISOString();

  // PASSO 1: BLINDAGEM DO PAYLOAD DE UPDATE
  // Inclui explicitamente name e slug quando fornecidos e nunca altera id/created_at
  const dbUpdates: Record<string, any> = { updated_at: now };
  if (data.name !== undefined) dbUpdates.name = String(data.name).trim();
  if (data.category !== undefined) dbUpdates.category = String(data.category).trim();
  if (data.address !== undefined) dbUpdates.address = String(data.address).trim();
  if (data.phone !== undefined) dbUpdates.phone = String(data.phone).trim();
  if (data.email !== undefined) dbUpdates.email = String(data.email).trim();
  if (data.currency !== undefined) dbUpdates.currency = data.currency;
  if (data.googleReviewUrl !== undefined) dbUpdates.google_review_url = data.googleReviewUrl || null;
  if (data.logoUrl !== undefined) dbUpdates.logo_url = data.logoUrl || null;
  if (data.bannerUrl !== undefined) dbUpdates.banner_url = data.bannerUrl || null;
  if (data.planId !== undefined) dbUpdates.plan_id = data.planId;
  if (data.subscriptionStatus !== undefined) dbUpdates.subscription_status = data.subscriptionStatus;
  if (data.trialEndsAt !== undefined) dbUpdates.trial_ends_at = data.trialEndsAt;
  if (data.unlockedTemplateIds !== undefined) {
    dbUpdates.unlocked_template_ids = Array.isArray(data.unlockedTemplateIds)
      ? data.unlockedTemplateIds
      : [];
  }
  if (data.customDomain !== undefined) {
    const cleanDomain = normalizeCustomDomain(data.customDomain);
    dbUpdates.custom_domain = cleanDomain || null;
  }
  if (data.customRedirectUrl !== undefined) {
    const redirCheck = normalizeRedirectUrl(data.customRedirectUrl);
    if (!redirCheck.valid) {
      throw new Error(redirCheck.error || 'URL de redirecionamento inválido.');
    }
    dbUpdates.custom_redirect_url = redirCheck.normalized || null;
  }
  if (data.recoveryCouponEnabled !== undefined) {
    dbUpdates.recovery_coupon_enabled = Boolean(data.recoveryCouponEnabled);
  }
  if (data.recoveryCouponTitle !== undefined) {
    dbUpdates.recovery_coupon_title = String(data.recoveryCouponTitle).trim() || null;
  }
  if (data.recoveryCouponOffer !== undefined) {
    dbUpdates.recovery_coupon_offer = String(data.recoveryCouponOffer).trim() || null;
  }
  if (data.recoveryCouponCode !== undefined) {
    dbUpdates.recovery_coupon_code = String(data.recoveryCouponCode).trim().toUpperCase() || null;
  }
  if (data.recoveryCouponValidityDays !== undefined) {
    const parsedDays = Math.max(1, Math.min(365, Number(data.recoveryCouponValidityDays) || 30));
    dbUpdates.recovery_coupon_validity_days = parsedDays;
  }
  if (data.recoveryCouponRules !== undefined) {
    dbUpdates.recovery_coupon_rules = String(data.recoveryCouponRules).trim() || null;
  }
  if (data.recoveryBannerUrl !== undefined) {
    dbUpdates.recovery_banner_url = String(data.recoveryBannerUrl).trim() || null;
  }
  if (data.recoveryBannerType !== undefined) {
    dbUpdates.recovery_banner_type =
      data.recoveryBannerType === 'thin' || data.recoveryBannerType === 'vertical'
        ? data.recoveryBannerType
        : 'wide';
  }

  let cleanSlug = existingSlug;
  if (data.slug !== undefined && String(data.slug).trim()) {
    const candidateSlug = slugify(String(data.slug));
    if (candidateSlug) {
      dbUpdates.slug = candidateSlug;
      cleanSlug = candidateSlug;
    }
  } else if (existingSlug) {
    dbUpdates.slug = existingSlug;
  }

  if (dbUpdates.name === undefined && existing?.name) {
    dbUpdates.name = existing.name;
  }

  const safeStatus = data.status || existing?.status || 'active';
  dbUpdates.status = safeStatus;

  delete dbUpdates.id;
  delete dbUpdates.tenant_id;
  delete dbUpdates.created_at;
  delete dbUpdates.createdAt;

  // 1. Persistência PRIMÁRIA no Supabase (SEMPRE por .eq('id', establishmentId) antes de disparar eventos de sync)
  let supaUpdates = { ...dbUpdates };
  for (let attempt = 0; attempt < 16; attempt++) {
    const { error: bizErr } = await supabase
      .from('businesses')
      .update(supaUpdates)
      .eq('id', establishmentId);

    if (!bizErr) break;

    // Erro de slug duplicado no banco (unique constraint)
    if (bizErr.code === '23505' || /duplicate key/i.test(bizErr.message || '')) {
      throw new Error(`O slug "${cleanSlug}" já está a ser utilizado por outro estabelecimento.`);
    }

    const colMatch =
      bizErr.message?.match(/Could not find the '([^']+)' column/i) ||
      bizErr.message?.match(/column "([^"]+)" of relation/i);
    if (colMatch && colMatch[1] && colMatch[1] in supaUpdates) {
      delete supaUpdates[colMatch[1]];
      continue;
    }

    console.error('[Supabase updateBusiness error]:', bizErr);
    throw new Error(bizErr.message || 'Erro ao guardar alterações na base de dados.');
  }

  // Se o slug foi alterado, atualizar também eventuais placas NFC/QR ligadas a este estabelecimento
  if (cleanSlug && existingSlug && cleanSlug !== existingSlug) {
    try {
      await supabase
        .from('nfc_plates')
        .update({
          redirect_url: `/r/${encodeURIComponent(cleanSlug)}`,
          updated_at: now
        })
        .eq('merchant_id', establishmentId);
    } catch (plateErr) {
      console.warn('[updateBusiness nfc_plates redirect_url sync notice]:', plateErr);
    }
  }

  // 2. Atualizar estado em memória e localStorage (apenas após confirmação do Supabase, garantindo que não há reversão)
  const normalizedCustomDomainForState =
    data.customDomain !== undefined
      ? normalizeCustomDomain(data.customDomain) || undefined
      : undefined;
  const normalizedCustomRedirectForState =
    data.customRedirectUrl !== undefined
      ? normalizeRedirectUrl(data.customRedirectUrl).normalized || undefined
      : undefined;

  let updatedRecord: Business | null = null;
  runtimeBusinesses = currentAll.map((b) => {
    if (b.id === establishmentId) {
      updatedRecord = {
        ...b,
        ...data,
        id: b.id,
        name: dbUpdates.name || b.name,
        slug: cleanSlug || b.slug,
        customDomain:
          data.customDomain !== undefined ? normalizedCustomDomainForState : b.customDomain,
        customRedirectUrl:
          data.customRedirectUrl !== undefined ? normalizedCustomRedirectForState : b.customRedirectUrl,
        ownerId: b.ownerId,
        status: safeStatus,
        createdAt: b.createdAt,
        updatedAt: now
      };
      return updatedRecord;
    }
    return b;
  });

  if (!updatedRecord && existing) {
    updatedRecord = {
      ...existing,
      ...data,
      id: establishmentId,
      name: dbUpdates.name || existing.name,
      slug: cleanSlug || existing.slug,
      customDomain:
        data.customDomain !== undefined ? normalizedCustomDomainForState : existing.customDomain,
      customRedirectUrl:
        data.customRedirectUrl !== undefined ? normalizedCustomRedirectForState : existing.customRedirectUrl,
      status: safeStatus,
      updatedAt: now
    };
  }

  saveCachedBusinesses(runtimeBusinesses);
  pushGlobalCloudData({ businesses: runtimeBusinesses }).catch(() => {});

  // 3. Persistência secundária no Backend REST API (/api/businesses/:id)
  try {
    const putRes = await fetch(`/api/businesses/${encodeURIComponent(establishmentId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...data,
        id: establishmentId,
        name: dbUpdates.name,
        slug: cleanSlug,
        status: safeStatus,
        updatedAt: now
      })
    });
    if (putRes.status === 404 && updatedRecord) {
      await fetch('/api/businesses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedRecord)
      });
    }
  } catch (apiErr) {
    console.warn('[updateBusiness API sync warning]:', apiErr);
  }

  // 4. Notifica ouvintes globais APENAS após persistência concluída (evita race condition de rollback)
  notifyDataChanged();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('reputaflow_businesses_updated'));
    window.dispatchEvent(new CustomEvent('reputaflow_nfc_sync'));
  }

  return updatedRecord;
}

export const updateEstablishment = updateBusiness;

export async function deleteBusiness(id: string): Promise<void> {
  const cleanId = String(id || '').trim();
  const currentAll = mergeBusinessLists(readCachedBusinesses(), runtimeBusinesses);
  const target = currentAll.find(
    (b) => b.id === cleanId || b.slug.toLowerCase() === cleanId.toLowerCase()
  );
  const targetSlug = target?.slug ? target.slug.toLowerCase().trim() : '';
  const targetName = target?.name ? target.name.trim() : '';
  const targetNameKey = normalizeKey(targetName);

  // 1. Mark ID, slug, and normalized name as permanently deleted
  markBusinessKeyDeleted(cleanId);
  if (targetSlug) markBusinessKeyDeleted(targetSlug);
  if (targetName) markBusinessKeyDeleted(targetName);

  // 2. Remove from runtime and localStorage cache
  runtimeBusinesses = currentAll.filter(
    (b) =>
      b.id !== cleanId &&
      (!targetSlug || b.slug.toLowerCase() !== targetSlug) &&
      (!targetNameKey || normalizeKey(b.name) !== targetNameKey)
  );
  saveCachedBusinesses(runtimeBusinesses);

  // 3. Unlink any QR/NFC plate pointing to the deleted business in localStorage
  let updatedPlates: any[] | undefined = undefined;
  try {
    if (typeof window !== 'undefined') {
      const rawPlates = localStorage.getItem('reputaflow_nfc_plates_cache');
      const localPlates: any[] = rawPlates ? JSON.parse(rawPlates) : [];
      if (Array.isArray(localPlates)) {
        updatedPlates = localPlates.map((p: any) => {
          if (!p) return p;
          const pMid = String(p.merchant_id || '').trim();
          const pSlug = String(p.merchant_slug || '').toLowerCase().trim();
          const pNameKey = normalizeKey(p.merchant_name || '');
          if (
            pMid === cleanId ||
            (targetSlug && pSlug === targetSlug) ||
            (targetNameKey && pNameKey === targetNameKey)
          ) {
            return {
              ...p,
              status: 'inactive',
              merchant_id: null,
              redirect_url: null,
              merchant_name: undefined,
              merchant_slug: undefined,
              merchant_logo_url: undefined,
              updated_at: new Date().toISOString()
            };
          }
          return p;
        });
        localStorage.setItem('reputaflow_nfc_plates_cache', JSON.stringify(updatedPlates));
      }
    }
  } catch {}

  // 4. Push permanent deletion to CloudSync
  pushGlobalCloudData({
    businesses: runtimeBusinesses,
    nfcPlates: updatedPlates,
    deletedBusinessIds: Array.from(readDeletedBusinessKeys())
  }).catch(() => {});

  notifyDataChanged();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('reputaflow_businesses_updated'));
    window.dispatchEvent(new CustomEvent('reputaflow_nfc_sync'));
  }

  // 5. Delete from Backend Server REST API (PostgreSQL & data/db.json)
  try {
    await fetch(`/api/businesses/${encodeURIComponent(cleanId)}`, { method: 'DELETE' });
    if (targetSlug && targetSlug !== cleanId.toLowerCase()) {
      await fetch(`/api/businesses/${encodeURIComponent(targetSlug)}`, { method: 'DELETE' });
    }
  } catch (apiErr) {
    console.warn('[deleteBusiness API warning]:', apiErr);
  }

  // 6. Delete from Supabase (`businesses` and dependent tables + unlink `nfc_plates`)
  try {
    await supabase.from('reviews').delete().eq('business_id', cleanId);
    await supabase.from('feedback').delete().eq('business_id', cleanId);
    await supabase.from('recovery_cases').delete().eq('business_id', cleanId);
    await supabase.from('customers').delete().eq('business_id', cleanId);
    await supabase.from('businesses').delete().eq('id', cleanId);
    if (targetSlug) {
      await supabase.from('businesses').delete().eq('slug', targetSlug);
    }
    if (targetName) {
      await supabase.from('businesses').delete().eq('name', targetName);
    }
  } catch {}

  try {
    await supabase
      .from('nfc_plates')
      .update({ status: 'inactive', merchant_id: null, redirect_url: null })
      .eq('merchant_id', cleanId);
    if (targetSlug) {
      await supabase
        .from('nfc_plates')
        .update({ status: 'inactive', merchant_id: null, redirect_url: null })
        .eq('redirect_url', `/r/${encodeURIComponent(targetSlug)}`);
    }
  } catch {}
}

// ==========================================
// REVIEWS SERVICE (SUPABASE ONLY)
// ==========================================
function mapReviewRow(row: any): Review {
  return {
    id: String(row.id || ''),
    businessId: String(row.business_id || row.businessId || row.merchant_id || ''),
    customerId: row.customer_id || row.customerId || undefined,
    customerName: row.customer_name || row.customerName || 'Cliente',
    customerPhone: row.customer_phone || row.customerPhone || '',
    customerEmail: row.customer_email || row.customerEmail || '',
    rating: Number(row.rating || 5),
    channel: (row.channel as any) || 'qr',
    createdAt: row.created_at || row.createdAt || new Date().toISOString()
  };
}

export function subscribeReviews(businessId: string | null, callback: (reviews: Review[]) => void) {
  let isSubscribed = true;

  const fetchReviews = async () => {
    try {
      // 1. PRIMARY SINGLE SOURCE OF TRUTH: SUPABASE
      let query = supabase.from('reviews').select('*').order('created_at', { ascending: false });
      if (businessId) {
        query = query.eq('business_id', businessId);
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const mapped = data.map(mapReviewRow);
        if (!businessId) {
          runtimeReviews = mapped;
        } else {
          const others = runtimeReviews.filter((r) => !isMatchingBusiness(r.businessId, businessId));
          runtimeReviews = [...mapped, ...others];
        }
        if (isSubscribed) {
          callback(mapped);
        }
        return;
      }

      // 2. Fallback: Server API (/api/reviews)
      const url = '/api/reviews' + (businessId ? `?businessId=${encodeURIComponent(businessId)}` : '');
      const apiRes = await fetch(url, { cache: 'no-store' }).catch(() => null);
      const contentType = apiRes?.headers?.get('content-type') || '';
      if (apiRes && apiRes.ok && contentType.includes('application/json')) {
        const apiData = await apiRes.json();
        if (Array.isArray(apiData)) {
          const mapped = apiData.map(mapReviewRow);
          if (!businessId) {
            runtimeReviews = mapped;
          } else {
            const others = runtimeReviews.filter((r) => !isMatchingBusiness(r.businessId, businessId));
            runtimeReviews = [...mapped, ...others];
          }
          if (isSubscribed) {
            const filtered = businessId
              ? mapped.filter((r) => isMatchingBusiness(r.businessId, businessId))
              : runtimeReviews;
            callback(filtered);
          }
          return;
        }
      }
    } catch (err) {
      console.warn('[subscribeReviews notice]:', err);
    }

    if (isSubscribed) {
      const filtered = businessId
        ? runtimeReviews.filter((r) => isMatchingBusiness(r.businessId, businessId))
        : runtimeReviews;
      callback(filtered);
    }
  };

  fetchReviews();

  const unsubscribeRealtime = createSafeTableSubscription('reviews', fetchReviews);
  const interval = setInterval(fetchReviews, 3000);
  const handleSync = () => {
    fetchReviews();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('reputaflow_live_sync', handleSync);
  }

  return () => {
    isSubscribed = false;
    unsubscribeRealtime();
    clearInterval(interval);
    if (typeof window !== 'undefined') {
      window.removeEventListener('reputaflow_live_sync', handleSync);
    }
  };
}

export async function addReview(data: Omit<Review, 'id' | 'createdAt'>): Promise<Review> {
  const id = `rev_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();

  const newReview: Review = {
    ...data,
    id,
    createdAt: now
  };

  // 1. Primary persistence: Server API (/api/reviews) -> Cloud SQL & data/db.json
  try {
    await fetch('/api/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newReview)
    });
  } catch (apiErr) {
    console.warn('[Server API /api/reviews catch]:', apiErr);
  }

  // 2. Secondary persistence: Supabase
  try {
    const { error } = await supabase.from('reviews').insert([
      {
        id,
        business_id: newReview.businessId,
        customer_name: newReview.customerName || null,
        customer_phone: newReview.customerPhone || null,
        customer_email: newReview.customerEmail || null,
        rating: newReview.rating,
        channel: newReview.channel,
        created_at: now
      }
    ]);
    if (error) {
      console.warn('[Supabase addReview warning]:', error.message);
    }
  } catch (err) {
    console.warn('[Supabase addReview catch]:', err);
  }

  // Auto upsert customer in CRM
  if (newReview.customerName || newReview.customerPhone || newReview.customerEmail) {
    try {
      await upsertCustomerFromReview(newReview);
    } catch {}
  }

  runtimeReviews = [newReview, ...runtimeReviews.filter((r) => r.id !== id)];
  notifyDataChanged();
  return newReview;
}

export const submitReview = async (data: any): Promise<Review & { reviewId: string }> => {
  const rev = await addReview(data);
  return { ...rev, reviewId: rev.id };
};

async function deleteSupabaseRowStrict(table: string, id: string): Promise<void> {
  const cleanId = String(id || '').trim();
  if (!cleanId) return;

  const { data, error } = await supabase
    .from(table)
    .delete()
    .eq('id', cleanId)
    .select('id');

  if (error) {
    throw new Error(`Erro Supabase (${table}): ${error.message}`);
  }

  if (!data || data.length === 0) {
    const { data: stillThere, error: checkErr } = await supabase
      .from(table)
      .select('id')
      .eq('id', cleanId)
      .maybeSingle();

    if (!checkErr && stillThere) {
      throw new Error(
        `A regra de segurança (RLS) do Supabase na tabela "${table}" impediu a exclusão deste registo. Verifique a política de DELETE no Supabase.`
      );
    }
  }
}

export async function deleteReview(reviewId: string): Promise<void> {
  await deleteSupabaseRowStrict('reviews', reviewId);
  runtimeReviews = runtimeReviews.filter((r) => r.id !== reviewId);
  notifyDataChanged();
}

export async function deleteFeedback(feedbackId: string): Promise<void> {
  await deleteSupabaseRowStrict('feedback', feedbackId);
  runtimeFeedback = runtimeFeedback.filter((f) => f.id !== feedbackId);
  notifyDataChanged();
}

export async function clearAllReviews(businessId?: string): Promise<void> {
  try {
    if (businessId) {
      await supabase.from('reviews').delete().eq('business_id', businessId);
    } else {
      await supabase.from('reviews').delete().neq('id', '');
    }
  } catch (err) {
    console.error('[Supabase clearAllReviews error]:', err);
  }

  runtimeReviews = businessId ? runtimeReviews.filter((r) => !isMatchingBusiness(r.businessId, businessId)) : [];
  notifyDataChanged();
}

// ==========================================
// FEEDBACK & RECOVERY CASES SERVICE (SUPABASE ONLY)
// ==========================================
function mapFeedbackRow(row: any): Feedback {
  return {
    id: String(row.id || ''),
    businessId: String(row.business_id || row.businessId || ''),
    reviewId: String(row.review_id || row.reviewId || ''),
    customerId: row.customer_id || row.customerId || undefined,
    customerName: row.customer_name || row.customerName || 'Cliente',
    customerPhone: row.customer_phone || row.customerPhone || '',
    customerEmail: row.customer_email || row.customerEmail || '',
    rating: Number(row.rating || 1),
    question1: row.question1 || '',
    question2: row.question2 || '',
    question3WantsContact: Boolean(row.question3_wants_contact ?? row.question3WantsContact ?? true),
    createdAt: row.created_at || row.createdAt || new Date().toISOString()
  };
}

export function subscribeFeedback(businessId: string | null, callback: (feedbackList: Feedback[]) => void) {
  let isSubscribed = true;

  const fetchFeedback = async () => {
    try {
      let query = supabase.from('feedback').select('*').order('created_at', { ascending: false });
      if (businessId) {
        query = query.eq('business_id', businessId);
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const mapped = data.map(mapFeedbackRow);
        if (!businessId) {
          runtimeFeedback = mapped;
        } else {
          const others = runtimeFeedback.filter((f) => !isMatchingBusiness(f.businessId, businessId));
          runtimeFeedback = [...mapped, ...others];
        }
        if (isSubscribed) {
          callback(mapped);
        }
        return;
      }
    } catch (err) {
      console.warn('[Supabase subscribeFeedback error]:', err);
    }

    if (isSubscribed) {
      const filtered = businessId
        ? runtimeFeedback.filter((f) => isMatchingBusiness(f.businessId, businessId))
        : runtimeFeedback;
      callback(filtered);
    }
  };

  fetchFeedback();

  const unsubscribeRealtime = createSafeTableSubscription('feedback', fetchFeedback);
  const interval = setInterval(fetchFeedback, 3000);
  const handleSync = () => {
    fetchFeedback();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('reputaflow_live_sync', handleSync);
  }

  return () => {
    isSubscribed = false;
    unsubscribeRealtime();
    clearInterval(interval);
    if (typeof window !== 'undefined') {
      window.removeEventListener('reputaflow_live_sync', handleSync);
    }
  };
}

function mapRecoveryRow(row: any): RecoveryCase {
  return {
    id: String(row.id || ''),
    businessId: String(row.business_id || row.businessId || ''),
    customerId: row.customer_id || row.customerId || undefined,
    reviewId: String(row.review_id || row.reviewId || ''),
    feedbackId: row.feedback_id || row.feedbackId || '',
    customerName: row.customer_name || row.customerName || 'Cliente',
    customerPhone: row.customer_phone || row.customerPhone || '',
    customerEmail: row.customer_email || row.customerEmail || '',
    rating: Number(row.rating || 1),
    status: (row.status as RecoveryCaseStatus) || 'novo',
    notes: row.notes || '',
    assignedTo: row.assigned_to || row.assignedTo || '',
    resolvedAt: row.resolved_at || row.resolvedAt || undefined,
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || row.updatedAt || new Date().toISOString()
  };
}

export function subscribeRecoveryCases(businessId: string | null, callback: (cases: RecoveryCase[]) => void) {
  let isSubscribed = true;

  const fetchCases = async () => {
    try {
      // 1. PRIMARY SINGLE SOURCE OF TRUTH: SUPABASE
      let query = supabase.from('recovery_cases').select('*').order('created_at', { ascending: false });
      if (businessId) {
        query = query.eq('business_id', businessId);
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const mapped = data.map(mapRecoveryRow);
        if (!businessId) {
          runtimeRecoveryCases = mapped;
        } else {
          const others = runtimeRecoveryCases.filter((c) => !isMatchingBusiness(c.businessId, businessId));
          runtimeRecoveryCases = [...mapped, ...others];
        }
        if (isSubscribed) {
          callback(mapped);
        }
        return;
      }

      // 2. Fallback: Server API (/api/recovery-cases)
      const url = '/api/recovery-cases' + (businessId ? `?businessId=${encodeURIComponent(businessId)}` : '');
      const apiRes = await fetch(url, { cache: 'no-store' }).catch(() => null);
      const contentType = apiRes?.headers?.get('content-type') || '';
      if (apiRes && apiRes.ok && contentType.includes('application/json')) {
        const apiData = await apiRes.json();
        if (Array.isArray(apiData)) {
          const mapped = apiData.map(mapRecoveryRow);
          if (!businessId) {
            runtimeRecoveryCases = mapped;
          } else {
            const others = runtimeRecoveryCases.filter((c) => !isMatchingBusiness(c.businessId, businessId));
            runtimeRecoveryCases = [...mapped, ...others];
          }
          if (isSubscribed) {
            const filtered = businessId
              ? mapped.filter((c) => isMatchingBusiness(c.businessId, businessId))
              : runtimeRecoveryCases;
            callback(filtered);
          }
          return;
        }
      }
    } catch (err) {
      console.warn('[subscribeRecoveryCases notice]:', err);
    }

    if (isSubscribed) {
      const filtered = businessId
        ? runtimeRecoveryCases.filter((c) => isMatchingBusiness(c.businessId, businessId))
        : runtimeRecoveryCases;
      callback(filtered);
    }
  };

  fetchCases();

  const unsubscribeRealtime = createSafeTableSubscription('recovery_cases', fetchCases);
  const interval = setInterval(fetchCases, 3000);
  const handleSync = () => {
    fetchCases();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('reputaflow_live_sync', handleSync);
  }

  return () => {
    isSubscribed = false;
    unsubscribeRealtime();
    clearInterval(interval);
    if (typeof window !== 'undefined') {
      window.removeEventListener('reputaflow_live_sync', handleSync);
    }
  };
}

export async function addFeedbackAndCreateRecoveryCase(
  feedbackData: Omit<Feedback, 'id' | 'createdAt'>,
  reviewId: string
): Promise<{ feedback: Feedback; recoveryCase: RecoveryCase }> {
  const fbId = `fb_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
  const caseId = `rec_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();

  const feedback: Feedback = {
    ...feedbackData,
    id: fbId,
    reviewId,
    createdAt: now
  };

  const recoveryCase: RecoveryCase = {
    id: caseId,
    businessId: feedbackData.businessId,
    customerId: feedbackData.customerId,
    reviewId,
    feedbackId: fbId,
    customerName: feedbackData.customerName || 'Cliente Anónimo',
    customerPhone: feedbackData.customerPhone || '',
    customerEmail: feedbackData.customerEmail || '',
    rating: feedbackData.rating,
    status: 'novo',
    notes: feedbackData.question1 || feedbackData.question2
      ? `Motivo: ${feedbackData.question1 || 'Não informado'}. Melhorias: ${feedbackData.question2 || 'Não informado'}`
      : 'Avaliação insatisfatória (1-3 estrelas) recebida via QR Code.',
    createdAt: now,
    updatedAt: now
  };

  // 1. Primary persistence: Backend Server REST API (/api/recovery-cases and /api/feedback)
  try {
    await Promise.all([
      fetch('/api/recovery-cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(recoveryCase)
      }).catch((e) => console.warn('[Server API /api/recovery-cases error]:', e)),
      fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(feedback)
      }).catch((e) => console.warn('[Server API /api/feedback error]:', e))
    ]);
  } catch (apiErr) {
    console.warn('[Server API recovery/feedback warning]:', apiErr);
  }

  // 2. Secondary persistence: Supabase
  try {
    await Promise.all([
      supabase.from('feedback').insert([
        {
          id: fbId,
          business_id: feedback.businessId,
          review_id: reviewId,
          customer_name: feedback.customerName,
          customer_phone: feedback.customerPhone,
          customer_email: feedback.customerEmail || null,
          rating: feedback.rating,
          question1: feedback.question1,
          question2: feedback.question2,
          question3_wants_contact: feedback.question3WantsContact,
          created_at: now
        }
      ]),
      supabase.from('recovery_cases').insert([
        {
          id: caseId,
          business_id: recoveryCase.businessId,
          review_id: reviewId,
          feedback_id: fbId,
          customer_name: recoveryCase.customerName,
          customer_phone: recoveryCase.customerPhone,
          customer_email: recoveryCase.customerEmail || null,
          rating: recoveryCase.rating,
          status: recoveryCase.status,
          notes: recoveryCase.notes,
          created_at: now,
          updated_at: now
        }
      ])
    ]);
  } catch (err) {
    console.warn('[Supabase addFeedbackAndCreateRecoveryCase warning]:', err);
    // Also try alternate table names if Supabase schema has differences
    try {
      await supabase.from('feedback_cases').insert([{
        id: caseId,
        business_id: recoveryCase.businessId,
        customer_name: recoveryCase.customerName,
        customer_phone: recoveryCase.customerPhone,
        rating: recoveryCase.rating,
        status: recoveryCase.status,
        notes: recoveryCase.notes,
        created_at: now
      }]);
    } catch {}
  }

  // Auto upsert customer
  try {
    await upsertCustomerFromReview({
      id: reviewId,
      businessId: feedbackData.businessId,
      customerName: feedbackData.customerName,
      customerPhone: feedbackData.customerPhone,
      customerEmail: feedbackData.customerEmail,
      rating: feedbackData.rating,
      channel: 'qr',
      createdAt: now
    });
  } catch {}

  runtimeFeedback = [feedback, ...runtimeFeedback.filter((f) => f.id !== fbId)];
  runtimeRecoveryCases = [recoveryCase, ...runtimeRecoveryCases.filter((c) => c.id !== caseId)];
  notifyDataChanged();

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('reputaflow_recovery_case_created', { detail: recoveryCase }));
  }

  return { feedback, recoveryCase };
}

export const submitFeedbackAndRecovery = async (
  data: any,
  reviewId?: string
): Promise<{ feedback: Feedback; recoveryCase: RecoveryCase }> => {
  return await addFeedbackAndCreateRecoveryCase(data, data.reviewId || reviewId || '');
};

export async function updateRecoveryCaseStatus(
  caseId: string,
  status: RecoveryCaseStatus,
  notes?: string,
  customerId?: string
): Promise<void> {
  const now = new Date().toISOString();
  const updates: any = { status, updated_at: now };
  if (notes !== undefined) updates.notes = notes;
  if (status === 'resolvido' || status === 'cliente_recuperado') {
    updates.resolved_at = now;
  }

  try {
    await supabase.from('recovery_cases').update(updates).eq('id', caseId);
  } catch (err) {
    console.error('[Supabase updateRecoveryCaseStatus error]:', err);
  }

  if (customerId) {
    const custStatus = status === 'cliente_recuperado' ? 'recovered' : status === 'resolvido' ? 'active' : 'in_recovery';
    try {
      await supabase.from('customers').update({ status: custStatus, updated_at: now }).eq('id', customerId);
    } catch {}
  }

  runtimeRecoveryCases = runtimeRecoveryCases.map((c) => (c.id === caseId ? { ...c, status, notes: notes ?? c.notes, updatedAt: now } : c));
  notifyDataChanged();
}

export async function deleteRecoveryCase(
  caseId: string,
  options?: { deleteLinkedReview?: boolean; reviewId?: string; feedbackId?: string }
): Promise<void> {
  await deleteSupabaseRowStrict('recovery_cases', caseId);

  if (options?.deleteLinkedReview) {
    if (options.feedbackId) {
      try {
        await supabase.from('feedback').delete().eq('id', options.feedbackId);
        runtimeFeedback = runtimeFeedback.filter((f) => f.id !== options.feedbackId);
      } catch {}
    }
    if (options.reviewId) {
      try {
        await supabase.from('reviews').delete().eq('id', options.reviewId);
        runtimeReviews = runtimeReviews.filter((r) => r.id !== options.reviewId);
      } catch {}
    }
  }

  runtimeRecoveryCases = runtimeRecoveryCases.filter((c) => c.id !== caseId);
  notifyDataChanged();
}

// ==========================================
// CUSTOMERS CRM SERVICE (SUPABASE ONLY)
// ==========================================
function mapCustomerRow(row: any): Customer {
  return {
    id: String(row.id || ''),
    businessId: String(row.business_id || row.businessId || ''),
    name: row.name || 'Cliente',
    phone: row.phone || '',
    email: row.email || '',
    reviewsCount: Number(row.reviews_count ?? row.reviewsCount ?? 1),
    lastReviewAt: row.last_review_at || row.lastReviewAt || new Date().toISOString(),
    avgRating: Number(row.avg_rating ?? row.avgRating ?? 5),
    status: (row.status as any) || 'active',
    internalNotes: row.internal_notes || row.internalNotes || '',
    lastInteractionAt: row.last_interaction_at || row.lastInteractionAt || undefined,
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || row.updatedAt || new Date().toISOString()
  };
}

export function subscribeCustomers(businessId: string | null, callback: (customers: Customer[]) => void) {
  let isSubscribed = true;

  const fetchCustomers = async () => {
    try {
      // 1. PRIMARY SINGLE SOURCE OF TRUTH: SUPABASE
      let query = supabase.from('customers').select('*').order('last_review_at', { ascending: false });
      if (businessId) {
        query = query.eq('business_id', businessId);
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const mapped = data.map(mapCustomerRow);
        if (!businessId) {
          runtimeCustomers = mapped;
        } else {
          const others = runtimeCustomers.filter((c) => !isMatchingBusiness(c.businessId, businessId));
          runtimeCustomers = [...mapped, ...others];
        }
        if (isSubscribed) {
          callback(mapped);
        }
        return;
      }

      // 2. Fallback: Server API (/api/customers)
      const url = '/api/customers' + (businessId ? `?businessId=${encodeURIComponent(businessId)}` : '');
      const apiRes = await fetch(url, { cache: 'no-store' }).catch(() => null);
      const contentType = apiRes?.headers?.get('content-type') || '';
      if (apiRes && apiRes.ok && contentType.includes('application/json')) {
        const apiData = await apiRes.json();
        if (Array.isArray(apiData)) {
          const mapped = apiData.map(mapCustomerRow);
          if (!businessId) {
            runtimeCustomers = mapped;
          } else {
            const others = runtimeCustomers.filter((c) => !isMatchingBusiness(c.businessId, businessId));
            runtimeCustomers = [...mapped, ...others];
          }
          if (isSubscribed) {
            const filtered = businessId
              ? mapped.filter((c) => isMatchingBusiness(c.businessId, businessId))
              : runtimeCustomers;
            callback(filtered);
          }
          return;
        }
      }
    } catch (err) {
      console.warn('[subscribeCustomers notice]:', err);
    }

    if (isSubscribed) {
      const filtered = businessId
        ? runtimeCustomers.filter((c) => isMatchingBusiness(c.businessId, businessId))
        : runtimeCustomers;
      callback(filtered);
    }
  };

  fetchCustomers();

  const unsubscribeRealtime = createSafeTableSubscription('customers', fetchCustomers);
  const interval = setInterval(fetchCustomers, 3000);
  const handleSync = () => {
    fetchCustomers();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('reputaflow_live_sync', handleSync);
  }

  return () => {
    isSubscribed = false;
    unsubscribeRealtime();
    clearInterval(interval);
    if (typeof window !== 'undefined') {
      window.removeEventListener('reputaflow_live_sync', handleSync);
    }
  };
}

export async function upsertCustomerFromReview(review: Review): Promise<Customer> {
  const cleanPhone = (review.customerPhone || '').trim();
  const cleanEmail = (review.customerEmail || '').trim().toLowerCase();
  const cleanName = (review.customerName || 'Cliente').trim();
  const now = new Date().toISOString();

  let existing: Customer | null = null;

  try {
    let q = supabase.from('customers').select('*').eq('business_id', review.businessId);
    if (cleanPhone) {
      q = q.eq('phone', cleanPhone);
    } else if (cleanEmail) {
      q = q.eq('email', cleanEmail);
    }
    const { data } = await q;
    if (data && data.length > 0) {
      existing = mapCustomerRow(data[0]);
    }
  } catch {}

  if (existing) {
    const newCount = existing.reviewsCount + 1;
    const newAvg = Number(((existing.avgRating * existing.reviewsCount + review.rating) / newCount).toFixed(1));
    const nextStatus = review.rating <= 3 ? 'in_recovery' : existing.status === 'in_recovery' ? 'recovered' : 'active';

    const updatedCust: Customer = {
      ...existing,
      name: cleanName || existing.name,
      phone: cleanPhone || existing.phone,
      email: cleanEmail || existing.email,
      reviewsCount: newCount,
      avgRating: newAvg,
      lastReviewAt: now,
      status: nextStatus,
      updatedAt: now
    };

    try {
      await supabase.from('customers').update({
        name: updatedCust.name,
        phone: updatedCust.phone,
        email: updatedCust.email || null,
        reviews_count: newCount,
        avg_rating: newAvg,
        last_review_at: now,
        status: nextStatus,
        updated_at: now
      }).eq('id', existing.id);
    } catch {}

    runtimeCustomers = runtimeCustomers.map((c) => (c.id === existing?.id ? updatedCust : c));
    notifyDataChanged();
    return updatedCust;
  } else {
    const custId = `cust_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
    const newCust: Customer = {
      id: custId,
      businessId: review.businessId,
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      reviewsCount: 1,
      avgRating: review.rating,
      lastReviewAt: now,
      status: review.rating <= 3 ? 'in_recovery' : 'active',
      createdAt: now,
      updatedAt: now
    };

    try {
      await supabase.from('customers').insert([
        {
          id: custId,
          business_id: newCust.businessId,
          name: newCust.name,
          phone: newCust.phone || '',
          email: newCust.email || null,
          reviews_count: 1,
          avg_rating: review.rating,
          last_review_at: now,
          status: newCust.status,
          created_at: now,
          updated_at: now
        }
      ]);
    } catch {}

    runtimeCustomers = [newCust, ...runtimeCustomers];
    notifyDataChanged();
    return newCust;
  }
}

export async function addCustomer(data: Omit<Customer, 'id' | 'createdAt' | 'updatedAt'>): Promise<Customer> {
  const custId = `cust_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();
  const newCust: Customer = {
    ...data,
    id: custId,
    createdAt: now,
    updatedAt: now
  };

  try {
    await supabase.from('customers').insert([
      {
        id: custId,
        business_id: newCust.businessId,
        name: newCust.name,
        phone: newCust.phone || '',
        email: newCust.email || null,
        reviews_count: newCust.reviewsCount,
        avg_rating: newCust.avgRating,
        last_review_at: newCust.lastReviewAt,
        status: newCust.status,
        internal_notes: newCust.internalNotes || null,
        created_at: now,
        updated_at: now
      }
    ]);
  } catch (err) {
    console.error('[Supabase addCustomer error]:', err);
  }

  runtimeCustomers = [newCust, ...runtimeCustomers];
  notifyDataChanged();
  return newCust;
}

export async function updateCustomer(id: string, updates: Partial<Customer>): Promise<void> {
  const now = new Date().toISOString();
  const dbUpdates: any = { updated_at: now };
  if (updates.name !== undefined) dbUpdates.name = updates.name;
  if (updates.phone !== undefined) dbUpdates.phone = updates.phone;
  if (updates.email !== undefined) dbUpdates.email = updates.email;
  if (updates.status !== undefined) dbUpdates.status = updates.status;
  if (updates.internalNotes !== undefined) dbUpdates.internal_notes = updates.internalNotes;

  try {
    await supabase.from('customers').update(dbUpdates).eq('id', id);
  } catch (err) {
    console.error('[Supabase updateCustomer error]:', err);
  }

  runtimeCustomers = runtimeCustomers.map((c) => (c.id === id ? { ...c, ...updates, updatedAt: now } : c));
  notifyDataChanged();
}

export async function deleteCustomer(
  id: string,
  options?: { businessId?: string; customerPhone?: string }
): Promise<void> {
  await deleteSupabaseRowStrict('customers', id);

  // Best-effort cleanup of linked CRM history in Supabase
  try {
    await supabase.from('recovery_cases').delete().eq('customer_id', id);
  } catch {}
  try {
    await supabase.from('feedback').delete().eq('customer_id', id);
  } catch {}
  try {
    await supabase.from('reviews').delete().eq('customer_id', id);
  } catch {}

  if (options?.businessId && options?.customerPhone && options.customerPhone.trim()) {
    const cleanPhone = options.customerPhone.trim();
    try {
      await supabase
        .from('recovery_cases')
        .delete()
        .eq('business_id', options.businessId)
        .eq('customer_phone', cleanPhone);
    } catch {}
    try {
      await supabase
        .from('feedback')
        .delete()
        .eq('business_id', options.businessId)
        .eq('customer_phone', cleanPhone);
    } catch {}
    try {
      await supabase
        .from('reviews')
        .delete()
        .eq('business_id', options.businessId)
        .eq('customer_phone', cleanPhone);
    } catch {}
  }

  runtimeCustomers = runtimeCustomers.filter((c) => c.id !== id);
  runtimeRecoveryCases = runtimeRecoveryCases.filter(
    (rc) =>
      rc.customerId !== id &&
      !(
        options?.businessId &&
        options?.customerPhone &&
        isMatchingBusiness(rc.businessId, options.businessId) &&
        rc.customerPhone === options.customerPhone.trim()
      )
  );
  runtimeFeedback = runtimeFeedback.filter(
    (f) =>
      f.customerId !== id &&
      !(
        options?.businessId &&
        options?.customerPhone &&
        isMatchingBusiness(f.businessId, options.businessId) &&
        f.customerPhone === options.customerPhone.trim()
      )
  );
  runtimeReviews = runtimeReviews.filter(
    (r) =>
      r.customerId !== id &&
      !(
        options?.businessId &&
        options?.customerPhone &&
        isMatchingBusiness(r.businessId, options.businessId) &&
        r.customerPhone === options.customerPhone.trim()
      )
  );

  notifyDataChanged();
}

// ==========================================
// INTERACTIONS SERVICE
// ==========================================
export function subscribeInteractions(businessId: string | null, callback: (list: Interaction[]) => void) {
  let isSubscribed = true;

  const fetchInteractions = async () => {
    if (isSubscribed) callback([]);
  };

  fetchInteractions();
  return () => {
    isSubscribed = false;
  };
}

export async function addInteraction(data: Omit<Interaction, 'id' | 'createdAt'>): Promise<Interaction> {
  const id = `int_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();
  return { ...data, id, createdAt: now };
}

// ==========================================
// SUBSCRIPTION / TRIAL HELPERS
// ==========================================
export interface BusinessSubscriptionSummary {
  state: 'trial' | 'active' | 'frozen';
  isFrozen: boolean;
  isExpiredTrial: boolean;
  daysRemaining: number;
  label: string;
}

export function getBusinessSubscriptionState(business?: Business | null): BusinessSubscriptionSummary {
  if (!business) {
    return { state: 'active', isFrozen: false, isExpiredTrial: false, daysRemaining: 0, label: 'Ativo' };
  }

  const rawStatus = business.subscriptionStatus || 'active';

  if (rawStatus === 'frozen') {
    return {
      state: 'frozen',
      isFrozen: true,
      isExpiredTrial: false,
      daysRemaining: 0,
      label: 'Congelado'
    };
  }

  if (rawStatus === 'trial') {
    if (business.trialEndsAt) {
      const endMs = new Date(business.trialEndsAt).getTime();
      const nowMs = Date.now();
      if (!isNaN(endMs) && nowMs > endMs) {
        return {
          state: 'frozen',
          isFrozen: true,
          isExpiredTrial: true,
          daysRemaining: 0,
          label: 'Congelado (Expirado)'
        };
      }
      if (!isNaN(endMs)) {
        const days = Math.max(1, Math.ceil((endMs - nowMs) / (24 * 60 * 60 * 1000)));
        return {
          state: 'trial',
          isFrozen: false,
          isExpiredTrial: false,
          daysRemaining: days,
          label: `Teste (${days} ${days === 1 ? 'dia' : 'dias'})`
        };
      }
    }
    return {
      state: 'trial',
      isFrozen: false,
      isExpiredTrial: false,
      daysRemaining: 7,
      label: 'Teste (7 dias)'
    };
  }

  return {
    state: 'active',
    isFrozen: false,
    isExpiredTrial: false,
    daysRemaining: 0,
    label: 'Ativo'
  };
}

export function buildSuperAdminWhatsAppUrl(message: string, phoneRaw?: string | null): string {
  const fallbackPhone = getPlatformSettingsSync().supportWhatsapp || '+351937472634';
  const digits = String(phoneRaw || fallbackPhone).replace(/\D/g, '');
  const cleanNumber =
    digits.length === 9 ? `351${digits}` : digits.length >= 10 ? digits : '';
  const encoded = encodeURIComponent(message);
  return cleanNumber ? `https://wa.me/${cleanNumber}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function formatPlanBillingLabel(billingType: PlanBillingType): string {
  switch (billingType) {
    case 'gratis_7d':
      return '7 Dias Grátis';
    case 'unico':
      return 'Pagamento Único';
    case 'mensal':
      return 'Mensal';
    case 'anual':
      return 'Anual';
    default:
      return 'Mensal';
  }
}

export function formatPlanPriceDisplay(plan: Plan, currency: 'EUR' | 'BRL' = 'EUR'): string {
  if (plan.billingType === 'gratis_7d' || (plan.priceEur === 0 && plan.priceBrl === 0)) {
    return 'Grátis';
  }
  const suffix =
    plan.billingType === 'mensal'
      ? '/mês'
      : plan.billingType === 'anual'
      ? '/ano'
      : ' (único)';
  if (currency === 'BRL' && plan.priceBrl > 0) {
    return `R$ ${Number(plan.priceBrl).toFixed(0)}${suffix}`;
  }
  return `${Number(plan.priceEur).toFixed(0)}€${suffix}`;
}

// ==========================================
// PLANS (SUPABASE `saas_plans`)
// ==========================================
export const DEFAULT_PLANS: Plan[] = [
  {
    id: 'trial_7d',
    name: 'Teste 7 Dias Grátis',
    description: 'Acesso completo durante 7 dias para validar o sistema no balcão.',
    price: 0,
    priceEur: 0,
    priceBrl: 0,
    billingType: 'gratis_7d',
    durationDays: 7,
    currency: 'EUR',
    maxBusinesses: 1,
    maxReviewsMonth: 500,
    features: [
      'Filtro Inteligente 1-5 Estrelas',
      'CRM de Clientes',
      'Casos de Recuperação',
      'Cupão de Desculpas'
    ],
    isActive: true,
    sortOrder: 1
  },
  {
    id: 'reputacao',
    name: 'Plano Reputação',
    description: 'Blindagem de avaliações Google + Placas NFC/QR Code.',
    price: 120,
    priceEur: 120,
    priceBrl: 490,
    billingType: 'unico',
    durationDays: null,
    currency: 'EUR',
    maxBusinesses: 1,
    maxReviewsMonth: 1000,
    features: [
      'Filtro Inteligente 1-5 Estrelas',
      'Painel CRM & Recuperação',
      'Domínio Personalizado',
      'Pagamento Único'
    ],
    isActive: true,
    sortOrder: 2
  },
  {
    id: 'pro',
    name: 'Plano Profissional',
    description: 'Gestão completa de reputação, campanhas e suporte prioritário.',
    price: 180,
    priceEur: 180,
    priceBrl: 790,
    billingType: 'unico',
    durationDays: null,
    currency: 'EUR',
    maxBusinesses: 3,
    maxReviewsMonth: 5000,
    features: [
      'Tudo do Plano Reputação',
      'Banners & Cupões Personalizados',
      'Múltiplas Placas NFC',
      'Suporte Prioritário'
    ],
    isActive: true,
    sortOrder: 3
  }
];

function mapPlanRow(row: any): Plan {
  const priceEur = Number(row.price_eur ?? row.priceEur ?? row.price ?? 0);
  const priceBrl = Number(row.price_brl ?? row.priceBrl ?? 0);
  const billingRaw = String(row.billing_type || row.billingType || 'mensal').toLowerCase();
  const billingType: PlanBillingType =
    billingRaw === 'gratis_7d' || billingRaw === 'unico' || billingRaw === 'mensal' || billingRaw === 'anual'
      ? (billingRaw as PlanBillingType)
      : 'mensal';

  let features: string[] = [];
  if (Array.isArray(row.features)) {
    features = row.features.map((f: any) => String(f)).filter(Boolean);
  } else if (typeof row.features === 'string' && row.features.trim()) {
    try {
      const parsed = JSON.parse(row.features);
      if (Array.isArray(parsed)) features = parsed.map(String);
    } catch {
      features = row.features.split('\n').map((s: string) => s.trim()).filter(Boolean);
    }
  }

  return {
    id: String(row.id),
    name: String(row.name || 'Plano'),
    description: row.description ? String(row.description) : '',
    price: priceEur,
    priceEur,
    priceBrl,
    billingType,
    durationDays:
      row.duration_days !== undefined && row.duration_days !== null
        ? Number(row.duration_days)
        : row.durationDays !== undefined && row.durationDays !== null
        ? Number(row.durationDays)
        : null,
    currency: 'EUR',
    maxBusinesses: Number(row.max_businesses ?? row.maxBusinesses ?? 1),
    maxReviewsMonth: Number(row.max_reviews_month ?? row.maxReviewsMonth ?? 1000),
    features,
    isActive: row.is_active !== undefined ? Boolean(row.is_active) : row.isActive !== false,
    sortOrder: Number(row.sort_order ?? row.sortOrder ?? 99),
    updatedAt: row.updated_at || row.updatedAt || new Date().toISOString()
  };
}

export async function getPlans(): Promise<Plan[]> {
  try {
    const { data, error } = await supabase
      .from('saas_plans')
      .select('*')
      .order('sort_order', { ascending: true });

    if (!error && Array.isArray(data) && data.length > 0) {
      return data.map(mapPlanRow);
    }
  } catch (err) {
    console.warn('[getPlans Supabase warning]:', err);
  }
  return DEFAULT_PLANS;
}

export async function savePlan(plan: Plan): Promise<Plan> {
  const now = new Date().toISOString();
  const cleanId =
    plan.id && plan.id.trim()
      ? slugify(plan.id.trim()).replace(/-/g, '_')
      : slugify(plan.name).replace(/-/g, '_') || `plan_${Date.now().toString(36)}`;

  const payload = {
    id: cleanId,
    name: plan.name.trim(),
    description: (plan.description || '').trim(),
    price_eur: Number(plan.priceEur ?? plan.price ?? 0) || 0,
    price_brl: Number(plan.priceBrl ?? 0) || 0,
    billing_type: plan.billingType || 'mensal',
    duration_days:
      plan.durationDays !== undefined && plan.durationDays !== null && Number(plan.durationDays) > 0
        ? Math.round(Number(plan.durationDays))
        : null,
    features: Array.isArray(plan.features) ? plan.features.map((f) => f.trim()).filter(Boolean) : [],
    is_active: plan.isActive !== false,
    sort_order: Number(plan.sortOrder ?? 10),
    updated_at: now
  };

  const { data, error } = await supabase
    .from('saas_plans')
    .upsert([payload], { onConflict: 'id' })
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro Supabase (saas_plans): ${error.message}`);
  }

  notifyDataChanged();
  return data ? mapPlanRow(data) : mapPlanRow(payload);
}

export async function deletePlan(planId: string): Promise<void> {
  await deleteSupabaseRowStrict('saas_plans', planId);
  notifyDataChanged();
}

// ==========================================
// COUPON TEMPLATES (SUPABASE `coupon_templates`)
// ==========================================
export const COUPON_TEMPLATE_CATEGORIES: CouponTemplateCategory[] = [
  'Geral',
  'Barbearia',
  'Estética & Beleza',
  'Higienização',
  'Restauração',
  'Clínicas'
];

function mapCouponTemplateRow(row: any): CouponTemplate {
  const bannerRaw = String(row.banner_type || row.bannerType || 'wide').toLowerCase();
  const bannerType: CouponBannerType =
    bannerRaw === 'thin' || bannerRaw === 'vertical' ? (bannerRaw as CouponBannerType) : 'wide';

  const accessRaw = String(row.access_type || row.accessType || 'free').toLowerCase();
  const accessType: CouponAccessType =
    accessRaw === 'paid' || accessRaw === 'private' ? (accessRaw as CouponAccessType) : 'free';

  const catRaw = String(row.category || 'Geral');
  const category = (COUPON_TEMPLATE_CATEGORIES.includes(catRaw as CouponTemplateCategory)
    ? catRaw
    : 'Geral') as CouponTemplateCategory;

  return {
    id: String(row.id),
    title: String(row.title || 'Modelo sem título'),
    category,
    imageUrl: String(row.image_url || row.imageUrl || ''),
    bannerType,
    accessType,
    priceEur: Number(row.price_eur ?? row.priceEur ?? 0) || 0,
    isActive: row.is_active !== undefined ? Boolean(row.is_active) : row.isActive !== false,
    createdAt: row.created_at || row.createdAt || new Date().toISOString()
  };
}

export async function getCouponTemplates(): Promise<CouponTemplate[]> {
  try {
    const { data, error } = await supabase
      .from('coupon_templates')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Erro Supabase (coupon_templates): ${error.message}`);
    }
    return Array.isArray(data) ? data.map(mapCouponTemplateRow) : [];
  } catch (err) {
    console.warn('[getCouponTemplates warning]:', err);
    return [];
  }
}

export async function saveCouponTemplate(
  template: Omit<CouponTemplate, 'id' | 'createdAt'> & { id?: string; createdAt?: string }
): Promise<CouponTemplate> {
  const now = new Date().toISOString();
  const id =
    template.id && template.id.trim()
      ? template.id.trim()
      : `tpl_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`;

  const payload = {
    id,
    title: template.title.trim(),
    category: template.category || 'Geral',
    image_url: template.imageUrl.trim(),
    banner_type: template.bannerType || 'wide',
    access_type: template.accessType || 'free',
    price_eur: template.accessType === 'paid' ? Number(template.priceEur) || 0 : 0,
    is_active: template.isActive !== false,
    created_at: template.createdAt || now
  };

  const { data, error } = await supabase
    .from('coupon_templates')
    .upsert([payload], { onConflict: 'id' })
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro Supabase (coupon_templates): ${error.message}`);
  }

  notifyDataChanged();
  return data ? mapCouponTemplateRow(data) : mapCouponTemplateRow(payload);
}

export async function deleteCouponTemplate(id: string): Promise<void> {
  await deleteSupabaseRowStrict('coupon_templates', id);
  notifyDataChanged();
}

export async function setBusinessTemplateAccess(
  business: Business,
  templateId: string,
  unlocked: boolean
): Promise<string[]> {
  const current = Array.isArray(business.unlockedTemplateIds) ? business.unlockedTemplateIds : [];
  const nextSet = new Set(current.map(String));
  if (unlocked) {
    nextSet.add(templateId);
  } else {
    nextSet.delete(templateId);
  }
  const nextIds = Array.from(nextSet);
  await updateBusiness(business.id, { unlockedTemplateIds: nextIds });
  return nextIds;
}

// ==========================================
// PLATFORM SETTINGS
// ==========================================
const PLATFORM_SETTINGS_STORAGE_KEY = 'reputaflow_platform_settings_v1';
export const PLATFORM_SETTINGS_EVENT = 'reputaflow_platform_settings_updated';

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  id: 'default',
  platformName: 'GlowfyHub',
  platformLogoUrl: null,
  supportEmail: 'suporte@glowfyhub.com',
  supportWhatsapp: '+351 937 472 634',
  defaultGoogleReviewInstructions:
    'Agradecemos a sua avaliação sincera! O seu feedback ajuda outros clientes na comunidade.',
  allowPublicRegistration: false
};

/**
 * Ensures platform_logo_url is NEVER a Base64 data URI — only short HTTP(S) URLs or null.
 */
export function sanitizePlatformLogoUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^data:/i.test(trimmed)) {
    console.warn('[PlatformSettings] Base64 data URI bloqueado para platform_logo_url.');
    return null;
  }
  if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/')) {
    return null;
  }
  return trimmed;
}

function broadcastPlatformSettings(settings: PlatformSettings): void {
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(PLATFORM_SETTINGS_EVENT, { detail: settings }));
    } catch {}
  }
}

function writePlatformSettingsCache(settings: PlatformSettings): void {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PLATFORM_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {}
  }
}

export function getPlatformSettingsSync(): PlatformSettings {
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(PLATFORM_SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...DEFAULT_PLATFORM_SETTINGS,
          ...parsed,
          id: 'default',
          platformLogoUrl: sanitizePlatformLogoUrl(parsed.platformLogoUrl ?? parsed.platform_logo_url)
        };
      }
    } catch {}
  }
  return DEFAULT_PLATFORM_SETTINGS;
}

function mapPlatformSettingsRow(row: any, fallback: PlatformSettings): PlatformSettings {
  return {
    ...fallback,
    id: String(row?.id || 'default'),
    platformName: row?.platform_name ?? row?.platformName ?? fallback.platformName,
    platformLogoUrl: sanitizePlatformLogoUrl(
      row?.platform_logo_url !== undefined ? row.platform_logo_url : row?.platformLogoUrl ?? fallback.platformLogoUrl
    ),
    supportEmail: row?.support_email ?? row?.supportEmail ?? fallback.supportEmail,
    supportWhatsapp: row?.support_whatsapp ?? row?.supportWhatsapp ?? fallback.supportWhatsapp,
    defaultGoogleReviewInstructions:
      row?.default_google_review_instructions ??
      row?.defaultGoogleReviewInstructions ??
      fallback.defaultGoogleReviewInstructions,
    allowPublicRegistration:
      typeof row?.allow_public_registration === 'boolean'
        ? row.allow_public_registration
        : fallback.allowPublicRegistration
  };
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const local = getPlatformSettingsSync();
  try {
    const { data, error } = await supabase
      .from('platform_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (!error && data) {
      const merged = mapPlatformSettingsRow(data, local);
      writePlatformSettingsCache(merged);
      return merged;
    }

    if (error && !['PGRST205', '42P01', 'PGRST116'].includes(String(error.code || ''))) {
      console.warn('[getPlatformSettings] Supabase notice:', error.message);
    }
  } catch (err) {
    console.warn('[getPlatformSettings] Fallback to local cache:', err);
  }
  return local;
}

async function upsertPlatformSettingsRow(
  payload: Record<string, any>
): Promise<{ savedToSupabase: boolean; missingTable: boolean; errorMessage?: string }> {
  const candidatePayload: Record<string, any> = { ...payload };

  for (let attempt = 0; attempt < 6; attempt++) {
    const { error } = await supabase
      .from('platform_settings')
      .upsert(candidatePayload, { onConflict: 'id' });

    if (!error) {
      return { savedToSupabase: true, missingTable: false };
    }

    const code = String(error.code || '');
    const msg = String(error.message || '');

    if (code === 'PGRST205' || code === '42P01' || msg.includes('Could not find the table')) {
      console.warn('[PlatformSettings] Tabela public.platform_settings ainda não existe no Supabase.');
      return { savedToSupabase: false, missingTable: true, errorMessage: msg };
    }

    // Adaptively strip unknown column if schema only has subset of columns (e.g. only id + platform_logo_url)
    const missingColMatch =
      msg.match(/Could not find the '([^']+)' column/i) ||
      msg.match(/column "([^"]+)" of relation/i);
    if (missingColMatch && missingColMatch[1] && missingColMatch[1] in candidatePayload) {
      delete candidatePayload[missingColMatch[1]];
      continue;
    }

    return { savedToSupabase: false, missingTable: false, errorMessage: msg };
  }

  return { savedToSupabase: false, missingTable: false };
}

export async function savePlatformSettings(settings: Partial<PlatformSettings>): Promise<PlatformSettings> {
  const current = getPlatformSettingsSync();
  const nextLogoUrl =
    settings.platformLogoUrl !== undefined
      ? sanitizePlatformLogoUrl(settings.platformLogoUrl)
      : sanitizePlatformLogoUrl(current.platformLogoUrl);

  if (settings.platformLogoUrl && /^data:/i.test(settings.platformLogoUrl.trim())) {
    throw new Error('Não é permitido guardar imagens em Base64. Utilize o envio via Supabase Storage.');
  }

  const merged: PlatformSettings = {
    ...current,
    ...settings,
    id: 'default',
    platformLogoUrl: nextLogoUrl
  };

  writePlatformSettingsCache(merged);
  broadcastPlatformSettings(merged);

  await upsertPlatformSettingsRow({
    id: 'default',
    platform_logo_url: merged.platformLogoUrl,
    platform_name: merged.platformName,
    support_email: merged.supportEmail,
    support_whatsapp: merged.supportWhatsapp || null,
    default_google_review_instructions: merged.defaultGoogleReviewInstructions,
    updated_at: new Date().toISOString()
  });

  notifyDataChanged();
  return merged;
}

export async function savePlatformLogoUrl(
  logoUrl: string | null
): Promise<{ settings: PlatformSettings; savedToSupabase: boolean; missingTable: boolean }> {
  if (logoUrl && /^data:/i.test(logoUrl.trim())) {
    throw new Error('É proibido guardar imagens em Base64 na base de dados.');
  }

  const sanitized = sanitizePlatformLogoUrl(logoUrl);
  const current = getPlatformSettingsSync();
  const merged: PlatformSettings = {
    ...current,
    id: 'default',
    platformLogoUrl: sanitized
  };

  writePlatformSettingsCache(merged);
  broadcastPlatformSettings(merged);

  const dbResult = await upsertPlatformSettingsRow({
    id: 'default',
    platform_logo_url: sanitized,
    updated_at: new Date().toISOString()
  });

  notifyDataChanged();
  return {
    settings: merged,
    savedToSupabase: dbResult.savedToSupabase,
    missingTable: dbResult.missingTable
  };
}

