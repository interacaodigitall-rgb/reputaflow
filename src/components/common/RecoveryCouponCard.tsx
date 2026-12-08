import React, { useState } from 'react';
import { Copy, Check, Calendar, MessageCircle, Camera } from 'lucide-react';
import { Business, CouponBannerType } from '../../types';
import { BusinessLogo } from './BusinessLogo';

export const DEFAULT_RECOVERY_COUPON = {
  title: 'Pedimos Desculpa — Um Gesto por Nossa Conta',
  offer: '15% OFF na próxima visita',
  code: 'VOLTE15',
  validityDays: 30,
  rules: 'Uso único. Apresente este cupão no atendimento ou no WhatsApp.',
  bannerType: 'wide' as CouponBannerType
};

export interface RecoveryCouponConfig {
  title?: string;
  offer?: string;
  code?: string;
  validityDays?: number;
  rules?: string;
  bannerUrl?: string;
  bannerType?: CouponBannerType;
}

interface RecoveryCouponCardProps {
  business: Pick<Business, 'name' | 'logoUrl' | 'phone'>;
  customerName?: string;
  config?: RecoveryCouponConfig;
  /** Background Tailwind class matching the outer container so semicircular ticket cutouts blend seamlessly */
  notchBgClass?: string;
  /** Hides the top thin banner if it is already rendered as a top strip above the card */
  hideBannerImage?: boolean;
  isPreview?: boolean;
}

export function formatExpiryDatePt(validityDays: number = 30): string {
  const safeDays = Number.isFinite(validityDays) && validityDays > 0 ? Math.min(365, Math.round(validityDays)) : 30;
  const expiry = new Date(Date.now() + safeDays * 24 * 60 * 60 * 1000);
  const dd = String(expiry.getDate()).padStart(2, '0');
  const mm = String(expiry.getMonth() + 1).padStart(2, '0');
  const yyyy = expiry.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function buildWhatsAppRecoveryLink(params: {
  phone?: string;
  storeName: string;
  code: string;
  offer: string;
  expiryDate: string;
}): string {
  const cleanPhone = (params.phone || '').replace(/\D/g, '');
  const codePart = params.code ? params.code : 'RECUPERACAO';
  const offerPart = params.offer ? ` (${params.offer})` : '';
  const message = `Olá ${params.storeName}! Enviei o meu feedback privado e recebi o cupão de recuperação ${codePart}${offerPart}, válido até ${params.expiryDate}. Gostaria de utilizá-lo na minha próxima visita.`;
  const encoded = encodeURIComponent(message);
  if (cleanPhone.length >= 8) {
    return `https://wa.me/${cleanPhone}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export const RecoveryCouponCard: React.FC<RecoveryCouponCardProps> = ({
  business,
  customerName,
  config,
  notchBgClass = 'bg-white',
  hideBannerImage = false,
  isPreview = false
}) => {
  const [copied, setCopied] = useState(false);

  const title = (config?.title || '').trim() || DEFAULT_RECOVERY_COUPON.title;
  const offer = (config?.offer || '').trim() || DEFAULT_RECOVERY_COUPON.offer;
  const code = (config?.code || '').trim().toUpperCase();
  const displayCode = code || DEFAULT_RECOVERY_COUPON.code;
  const validityDays =
    config?.validityDays !== undefined && Number(config.validityDays) > 0
      ? Number(config.validityDays)
      : DEFAULT_RECOVERY_COUPON.validityDays;
  const rules = (config?.rules || '').trim() || DEFAULT_RECOVERY_COUPON.rules;
  const bannerUrl = (config?.bannerUrl || '').trim();
  const bannerType: CouponBannerType =
    config?.bannerType === 'thin' || config?.bannerType === 'vertical'
      ? config.bannerType
      : 'wide';

  const expiryDate = formatExpiryDatePt(validityDays);
  const displayCustomer = (customerName || '').trim() || 'Cliente Especial';
  const whatsappUrl = buildWhatsAppRecoveryLink({
    phone: business.phone,
    storeName: business.name || 'Estabelecimento',
    code: displayCode,
    offer,
    expiryDate
  });

  const handleCopyCode = async () => {
    const codeToCopy = bannerUrl ? code : displayCode;
    if (!codeToCopy) return;
    try {
      await navigator.clipboard.writeText(codeToCopy);
    } catch {
      // Fallback silencioso
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className={`w-full mx-auto space-y-3.5 ${bannerUrl && bannerType !== 'vertical' ? 'max-w-[380px]' : 'max-w-[340px]'}`}>
      {bannerUrl ? (
        /* Custom Banner Mode (Thin, Wide, or Vertical) */
        <div className="space-y-3">
          {!hideBannerImage && (
            <div className="w-full rounded-2xl shadow-lg shadow-slate-900/10 overflow-hidden border border-slate-200/80 bg-white">
              <img
                src={bannerUrl}
                alt={`Cupão de recuperação ${business.name}`}
                className={`w-full block ${
                  bannerType === 'thin'
                    ? 'h-auto max-h-[160px] object-contain bg-slate-50'
                    : bannerType === 'vertical'
                    ? 'h-auto max-h-[540px] object-contain bg-slate-50'
                    : 'h-auto max-h-[440px] object-contain bg-slate-50'
                }`}
              />
            </div>
          )}

          {/* Code & Validity Card beneath Custom Banner */}
          <div className="bg-[#FFFDF9] border border-slate-200/90 rounded-2xl p-4 text-center space-y-3 shadow-xs">
            <p className="text-[11px] font-medium text-slate-500">
              Exclusivo para:{' '}
              <span className="font-bold text-slate-900">{displayCustomer}</span>
            </p>

            {code && (
              <div className="bg-slate-900/[0.03] border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                <span className="font-mono text-lg tracking-widest font-bold text-slate-900 select-all pl-1 truncate">
                  {code}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition flex items-center gap-1 shrink-0 cursor-pointer ${
                    copied
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-900 hover:bg-black text-white'
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copiar Código</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100/80 px-3 py-1 rounded-lg">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span>Válido até {expiryDate}</span>
            </div>

            {rules && (
              <p className="text-[11px] text-slate-500 leading-relaxed">{rules}</p>
            )}
          </div>
        </div>
      ) : (
        /* Automatic Realistic Vertical Ticket Coupon */
        <div className="w-full rounded-2xl shadow-[0_14px_34px_-12px_rgba(15,23,42,0.22)] border border-slate-200/90 overflow-hidden bg-[#FFFDF9]">
          {/* Top Dark Header */}
          <div className="bg-[#111827] text-white px-5 pt-5 pb-4 text-center rounded-t-2xl">
            <div className="flex justify-center">
              <BusinessLogo
                url={business.logoUrl}
                name={business.name}
                size="md"
                rounded="rounded-xl"
                className="ring-2 ring-white/15 shadow-md"
              />
            </div>
            <h3 className="text-sm font-bold tracking-tight text-white mt-2.5 leading-snug">
              {business.name}
            </h3>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-300/90 mt-1">
              VALE DE RECUPERAÇÃO • USO ÚNICO
            </p>
          </div>

          {/* Main Body */}
          <div className="bg-[#FFFDF9] px-6 pt-5 pb-4 text-center space-y-2">
            <p className="text-xs font-semibold text-slate-600 leading-snug">{title}</p>
            <p className="text-2xl font-extrabold text-slate-900 tracking-tight leading-tight py-0.5">
              {offer}
            </p>
            <p className="text-[11px] font-medium text-slate-500 pt-1">
              Exclusivo para:{' '}
              <span className="font-bold text-slate-800">{displayCustomer}</span>
            </p>
          </div>

          {/* Physical Perforated Tear Line with Left & Right Semicircular Cutouts */}
          <div className="relative flex items-center bg-[#FFFDF9] py-2.5">
            <span
              aria-hidden="true"
              className={`absolute -left-3.5 w-7 h-7 rounded-full border-r border-slate-200/90 shadow-inner ${notchBgClass}`}
            />
            <div className="w-full border-t-2 border-dashed border-slate-300 mx-4" />
            <span
              aria-hidden="true"
              className={`absolute -right-3.5 w-7 h-7 rounded-full border-l border-slate-200/90 shadow-inner ${notchBgClass}`}
            />
          </div>

          {/* Bottom Section: Code, Expiry & Short Rules */}
          <div className="bg-[#FFFDF9] px-5 pt-2 pb-5 text-center space-y-3 rounded-b-2xl">
            <div className="bg-slate-900/[0.03] border border-slate-200/90 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
              <span className="font-mono text-lg tracking-widest font-bold text-slate-900 select-all pl-1 truncate">
                {displayCode}
              </span>
              <button
                type="button"
                onClick={handleCopyCode}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition flex items-center gap-1 shrink-0 cursor-pointer ${
                  copied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-900 hover:bg-black text-white'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copiar Código</span>
                  </>
                )}
              </button>
            </div>

            <div className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>Válido até {expiryDate}</span>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">{rules}</p>
          </div>
        </div>
      )}

      {/* Primary WhatsApp CTA below Coupon */}
      <div className="space-y-2 pt-0.5">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            if (isPreview) {
              e.preventDefault();
            }
          }}
          className="w-full py-3.5 px-5 bg-[#25D366] hover:bg-[#1EBE5D] text-white font-bold rounded-2xl text-xs sm:text-sm shadow-md shadow-emerald-600/20 transition flex items-center justify-center gap-2 cursor-pointer"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>Resgatar Cupão no WhatsApp</span>
        </a>
        <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5 text-center">
          <Camera className="w-3.5 h-3.5 shrink-0" />
          <span>Tire print deste cupão para guardar no seu telemóvel.</span>
        </p>
      </div>
    </div>
  );
};
