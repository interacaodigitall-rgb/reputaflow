import React, { useEffect, useRef, useState } from 'react';
import { Store } from 'lucide-react';
import { Business } from '../../types';
import { supabase } from '../../lib/supabase';
import {
  extractNfcPlateId,
  extractSlugFromUrl,
  findBestMatchingPlate,
  isPlateAssignedAndActive,
  isSamePlateCode,
  isSameDestinationUrl,
  normalizeCustomDomain,
  normalizeRedirectUrl
} from '../../lib/urlHelper';
import { incrementNfcScan, mapNfcRow } from '../../lib/nfcService';
import { fetchGlobalCloudData } from '../../lib/cloudSync';
import { getLocalBusinesses, mapBusinessRow, normalizeKey } from '../../lib/dbService';
import { PublicReviewPage } from './PublicReviewPage';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';
export const revalidate = 0;

interface NfcRedirectPageProps {
  plateId?: string;
}

function findBusinessInList(
  businesses: Business[],
  candidates: Array<string | null | undefined>
): Business | null {
  const cleanKeys = candidates
    .map((c) => normalizeKey(String(c || '')))
    .filter(Boolean);
  if (cleanKeys.length === 0) return null;

  for (const key of cleanKeys) {
    const match = businesses.find(
      (b) =>
        normalizeKey(b.id) === key ||
        normalizeKey(b.slug) === key ||
        normalizeKey(b.ownerId || '') === key
    );
    if (match) return match;
  }
  return null;
}

export const NfcRedirectPage: React.FC<NfcRedirectPageProps> = ({ plateId: propPlateId }) => {
  const handledRef = useRef(false);
  const [resolving, setResolving] = useState(true);
  const [resolvedBusiness, setResolvedBusiness] = useState<Business | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;
    handledRef.current = false;
    setResolving(true);
    setResolvedBusiness(null);
    setNotFoundCode(null);

    const resolveDynamicQrRoute = async () => {
      // Limpeza de cache de tenant anterior para evitar contaminação entre leituras
      try {
        localStorage.removeItem('active_tenant_slug');
        localStorage.removeItem('current_establishment_id');
        sessionStorage.clear();
      } catch {
        // ignore storage restrictions
      }

      const rawCode = (propPlateId || extractNfcPlateId() || '').trim();
      if (!rawCode) {
        if (!isCancelled) {
          setNotFoundCode('vazio');
          setResolving(false);
        }
        return;
      }

      const applyDestinationPriority = (biz: Business, scanId: string) => {
        if (isCancelled || handledRef.current) return;
        handledRef.current = true;

        // Contabiliza leitura da placa/QR em segundo plano
        incrementNfcScan(scanId || biz.slug || biz.id).catch(() => {});

        const currentHref = typeof window !== 'undefined' ? window.location.href : '';
        const currentHost =
          typeof window !== 'undefined' ? normalizeCustomDomain(window.location.hostname) : '';

        // PRIORIDADE 1: URL de Destino / Redirecionamento Personalizado (`custom_redirect_url`)
        const customRedir = normalizeRedirectUrl(biz.customRedirectUrl);
        if (customRedir.valid && customRedir.normalized) {
          if (!isSameDestinationUrl(customRedir.normalized, currentHref)) {
            window.location.replace(customRedir.normalized);
            return;
          }
        }

        // PRIORIDADE 2: Domínio Próprio do Estabelecimento (`custom_domain`)
        const cleanDomain = normalizeCustomDomain(biz.customDomain);
        if (cleanDomain && currentHost !== cleanDomain) {
          const domainUrl = `https://${cleanDomain}`;
          if (!isSameDestinationUrl(domainUrl, currentHref)) {
            window.location.replace(domainUrl);
            return;
          }
        }

        // PRIORIDADE 3: Nenhum configurado (ou já no destino) — renderiza a página pública diretamente em /qr/[code]
        setResolvedBusiness(biz);
        setResolving(false);
      };

      const strippedCode = rawCode.replace(/^#+/, '').trim();
      const cleanCode = strippedCode.toUpperCase();
      const isPureNumericOrLegacyPlate = /^(?:QRC|NFC|QR|PLACA|PLATE)?[-_]?\d+$/i.test(strippedCode);

      try {
        // 1. FONTE ÚNICA DA VERDADE (SUPABASE): Consulta fresca sem cache a `businesses` e `nfc_plates`
        // Inclui busca direta case-insensitive (`ilike`) para suportar tanto códigos numéricos ('003')
        // quanto alfanuméricos com hífen ('thesixbarber', 'thesixbarber-01', 'THESIXBARBER-01').
        const [supaBizRes, supaDirectPlateRes, supaNfcRes] = await Promise.all([
          supabase.from('businesses').select('*'),
          supabase.from('nfc_plates').select('*').ilike('id', strippedCode).limit(5),
          supabase.from('nfc_plates').select('*')
        ]);

        if (isCancelled) return;

        const supaRawBusinesses = Array.isArray(supaBizRes.data) ? supaBizRes.data : [];
        const supaBusinesses: Business[] = supaRawBusinesses
          .map(mapBusinessRow)
          .filter((b) => Boolean(b && b.id && b.name));

        const directMatchedPlates = Array.isArray(supaDirectPlateRes.data)
          ? supaDirectPlateRes.data
          : [];
        const allSupaPlates = Array.isArray(supaNfcRes.data) ? supaNfcRes.data : [];
        const combinedSupaPlates =
          directMatchedPlates.length > 0
            ? [...directMatchedPlates, ...allSupaPlates]
            : allSupaPlates;

        // 1a. Match prioritário na tabela `nfc_plates` (ex: /qr/002, /qr/thesixbarber, /qr/thesixbarber-01)
        if (combinedSupaPlates.length > 0) {
          const matchedNfc = findBestMatchingPlate(combinedSupaPlates, strippedCode);
          if (matchedNfc && isPlateAssignedAndActive(matchedNfc)) {
            const mappedPlate = mapNfcRow(matchedNfc, supaBusinesses);
            const targetSlug =
              mappedPlate.merchant_slug ||
              extractSlugFromUrl(mappedPlate.redirect_url) ||
              null;
            const matchedBiz = findBusinessInList(supaBusinesses, [
              mappedPlate.merchant_id,
              targetSlug
            ]);
            if (matchedBiz) {
              applyDestinationPriority(matchedBiz, mappedPlate.id || strippedCode);
              return;
            }
          }
        }

        // 1b. Match direto na tabela `businesses` pelo slug (ex: /qr/sixbarber sem placa dedicada)
        if (!isPureNumericOrLegacyPlate) {
          const directBiz = findBusinessInList(supaBusinesses, [strippedCode]);
          if (directBiz) {
            applyDestinationPriority(directBiz, strippedCode);
            return;
          }
        }

        // 1c. Fallback direto em `businesses` para qualquer identificador alfanumérico
        const fallbackDirectSupa = findBusinessInList(supaBusinesses, [strippedCode]);
        if (fallbackDirectSupa) {
          applyDestinationPriority(fallbackDirectSupa, strippedCode);
          return;
        }

        // 2. Fallback caso Supabase esteja temporariamente inacessível: Server API + CloudSync + Local
        const [serverPlate, cloudData] = await Promise.all([
          fetch(`/api/nfc/${encodeURIComponent(cleanCode)}?_v=${Date.now()}`, {
            cache: 'no-store'
          })
            .then(async (r) => {
              const ct = r.headers.get('content-type') || '';
              if (r.ok && ct.includes('application/json')) return await r.json();
              return null;
            })
            .catch(() => null),
          fetchGlobalCloudData(true).catch(() => null)
        ]);

        if (isCancelled || handledRef.current) return;

        const cloudBusinesses: Business[] = Array.isArray(cloudData?.businesses)
          ? cloudData.businesses.map(mapBusinessRow)
          : [];
        const allKnownBusinesses: Business[] = [
          ...supaBusinesses,
          ...cloudBusinesses,
          ...getLocalBusinesses()
        ];

        // Match direto nos comércios conhecidos
        const directFallbackBiz = findBusinessInList(allKnownBusinesses, [rawCode]);
        if (directFallbackBiz) {
          applyDestinationPriority(directFallbackBiz, rawCode);
          return;
        }

        // Match via placas de fallback (server/cloud)
        let cloudPlate = null;
        if (cloudData && Array.isArray(cloudData.nfcPlates) && cloudData.nfcPlates.length > 0) {
          const matched = findBestMatchingPlate(cloudData.nfcPlates, cleanCode);
          if (matched && isPlateAssignedAndActive(matched)) {
            cloudPlate = mapNfcRow(matched, allKnownBusinesses);
          }
        }

        const allCandidates = [
          serverPlate ? mapNfcRow(serverPlate, allKnownBusinesses) : null,
          cloudPlate
        ].filter((p): p is NonNullable<typeof p> => Boolean(p && isPlateAssignedAndActive(p)));

        const winningPlate = findBestMatchingPlate(allCandidates, cleanCode);
        if (winningPlate && isPlateAssignedAndActive(winningPlate)) {
          const targetSlug =
            winningPlate.merchant_slug || extractSlugFromUrl(winningPlate.redirect_url) || null;
          const resolvedFromPlate = findBusinessInList(allKnownBusinesses, [
            winningPlate.merchant_id,
            targetSlug
          ]);
          if (resolvedFromPlate) {
            applyDestinationPriority(resolvedFromPlate, winningPlate.id || cleanCode);
            return;
          }
        }

        // Resolução automática para códigos legados (001 -> sbk-barbershop, 002 -> mrnavalha)
        if (isPureNumericOrLegacyPlate) {
          const legacySlug = isSamePlateCode(cleanCode, '001')
            ? 'sbk-barbershop'
            : isSamePlateCode(cleanCode, '002')
            ? 'mrnavalha'
            : null;
          if (legacySlug) {
            const legacyBiz = findBusinessInList(allKnownBusinesses, [legacySlug]);
            if (legacyBiz) {
              applyDestinationPriority(legacyBiz, cleanCode);
              return;
            }
          }
        }

        if (!isCancelled) {
          setNotFoundCode(rawCode);
          setResolving(false);
        }
      } catch (err) {
        console.warn('[NfcRedirectPage resolution notice]:', err);
        if (!isCancelled) {
          setNotFoundCode(rawCode);
          setResolving(false);
        }
      }
    };

    resolveDynamicQrRoute();

    return () => {
      isCancelled = true;
    };
  }, [propPlateId]);

  // Prioridade 3: Renderiza diretamente a página pública de avaliação em /qr/[code]
  if (resolvedBusiness) {
    return (
      <PublicReviewPage
        key={resolvedBusiness.id}
        slug={resolvedBusiness.slug}
        businessOverride={resolvedBusiness}
        isCustomDomain={false}
        onBackToApp={undefined}
      />
    );
  }

  // Erro 404 limpo apenas se o código/slug realmente não existir
  if (notFoundCode) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center py-8 px-4 sm:px-6 font-sans">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-slate-200/80 p-8 text-center space-y-5">
          <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto border border-rose-100">
            <Store className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <span className="inline-block px-3 py-1 bg-rose-50 text-rose-700 text-[11px] font-extrabold rounded-full uppercase tracking-wider">
              Erro 404
            </span>
            <h1 className="text-xl font-extrabold text-slate-900">
              Estabelecimento não encontrado
            </h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              Não encontrámos nenhum estabelecimento registado para o identificador{' '}
              <code className="px-1.5 py-0.5 bg-slate-100 text-slate-800 rounded font-mono font-bold">
                {notFoundCode}
              </code>
              . Verifique se o QR Code ou link está correto.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Skeleton subtil enquanto consulta o destino atualizado no Supabase
  if (resolving) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-100/70 via-white to-slate-50 flex flex-col justify-center items-center py-8 px-4 sm:px-6 font-sans">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-100 p-8 space-y-6 animate-pulse">
          <div className="w-20 h-20 bg-slate-200 rounded-2xl mx-auto" />
          <div className="h-6 bg-slate-200 rounded-xl w-3/4 mx-auto" />
          <div className="h-4 bg-slate-100 rounded-lg w-1/2 mx-auto" />
          <div className="pt-6 border-t border-slate-100 flex justify-center gap-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="w-10 h-10 bg-slate-200 rounded-full" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return null;
};
