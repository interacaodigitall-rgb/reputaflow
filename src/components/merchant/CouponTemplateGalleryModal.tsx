import React, { useState, useEffect } from 'react';
import { X, Lock, Check, MessageCircle, Image as ImageIcon } from 'lucide-react';
import { Business, CouponBannerType, CouponTemplate } from '../../types';
import {
  COUPON_TEMPLATE_CATEGORIES,
  getCouponTemplates,
  buildSuperAdminWhatsAppUrl
} from '../../lib/dbService';

interface CouponTemplateGalleryModalProps {
  business: Business;
  currentBannerUrl?: string;
  onSelectTemplate: (template: CouponTemplate) => void;
  onClose: () => void;
}

const FORMAT_LABELS: Record<CouponBannerType, string> = {
  wide: 'Banner Largo',
  thin: 'Banner Fino',
  vertical: 'Cupão Vertical'
};

export const CouponTemplateGalleryModal: React.FC<CouponTemplateGalleryModalProps> = ({
  business,
  currentBannerUrl,
  onSelectTemplate,
  onClose
}) => {
  const [templates, setTemplates] = useState<CouponTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      setLoading(true);
      try {
        const all = await getCouponTemplates();
        const visible = all.filter((t) => t.isActive && t.accessType !== 'private');
        if (isMounted) setTemplates(visible);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, []);

  const filtered =
    selectedCategory === 'Todas'
      ? templates
      : templates.filter((t) => t.category === selectedCategory);

  const unlockedIds = new Set((business.unlockedTemplateIds || []).map(String));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Galeria de Modelos de Cupões
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Escolha um modelo pronto para a sua campanha de recuperação ou desbloqueie artes exclusivas.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>

        {/* Category Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {['Todas', ...COUPON_TEMPLATE_CATEGORIES].map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Content */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="rounded-2xl border border-slate-200 p-4 space-y-3 animate-pulse">
                <div className="h-40 bg-slate-100 rounded-xl" />
                <div className="h-4 bg-slate-100 rounded w-2/3" />
                <div className="h-9 bg-slate-100 rounded-xl" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center space-y-2 border border-dashed border-slate-200 rounded-2xl bg-slate-50/60">
            <ImageIcon className="w-8 h-8 text-slate-400 mx-auto" strokeWidth={1.75} />
            <p className="text-sm font-semibold text-slate-700">
              Sem modelos disponíveis nesta categoria
            </p>
            <p className="text-xs text-slate-500">
              Pode carregar a sua própria arte manualmente ou utilizar o cupão vertical automático.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((tpl) => {
              const isUnlocked = tpl.accessType === 'free' || unlockedIds.has(tpl.id);
              const isCurrentlySelected =
                Boolean(currentBannerUrl) && currentBannerUrl === tpl.imageUrl;

              const whatsappMessage = `Olá! Gostaria de adquirir/desbloquear o modelo de cupão '${tpl.title}' (${Number(tpl.priceEur || 0).toFixed(0)}€) para a minha loja ${business.name}.`;
              const whatsappHref = buildSuperAdminWhatsAppUrl(whatsappMessage);

              return (
                <div
                  key={tpl.id}
                  className={`rounded-2xl border overflow-hidden flex flex-col justify-between transition ${
                    isCurrentlySelected
                      ? 'border-slate-900 ring-1 ring-slate-900/10'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="h-44 bg-slate-50 border-b border-slate-100 p-3 flex items-center justify-center relative overflow-hidden">
                      <img
                        src={tpl.imageUrl}
                        alt={tpl.title}
                        referrerPolicy="no-referrer"
                        className={`max-h-full max-w-full object-contain rounded-lg ${
                          !isUnlocked ? 'opacity-90' : ''
                        }`}
                      />
                      {!isUnlocked && (
                        <div className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/90 text-white text-[11px] font-semibold tabular-nums">
                          <Lock className="w-3 h-3" strokeWidth={1.75} />
                          <span>Premium · {Number(tpl.priceEur || 0).toFixed(0)}€</span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 space-y-1">
                      <h3 className="text-sm font-bold text-slate-900 leading-snug">
                        {tpl.title}
                      </h3>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span>{tpl.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{FORMAT_LABELS[tpl.bannerType]}</span>
                      </div>
                    </div>
                  </div>

                  <div className="px-4 pb-4">
                    {isUnlocked ? (
                      <button
                        type="button"
                        onClick={() => onSelectTemplate(tpl)}
                        className={`w-full py-2.5 px-3 rounded-xl text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 min-h-[40px] cursor-pointer ${
                          isCurrentlySelected
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-900 hover:bg-slate-800 text-white'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={2} />
                        <span>{isCurrentlySelected ? 'Modelo em Utilização' : 'Usar este Modelo'}</span>
                      </button>
                    ) : (
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 min-h-[40px]"
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                        <span>Desbloquear no WhatsApp</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
