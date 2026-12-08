import React from 'react';
import { Lock, Check, MessageCircle, RefreshCw, LogOut, X } from 'lucide-react';
import { Business, Plan } from '../../types';
import {
  buildSuperAdminWhatsAppUrl,
  formatPlanBillingLabel,
  formatPlanPriceDisplay
} from '../../lib/dbService';
import { BusinessLogo } from '../common/BusinessLogo';

interface PlansListGridProps {
  business: Business;
  plans: Plan[];
  isFrozenContext?: boolean;
}

const PlansListGrid: React.FC<PlansListGridProps> = ({
  business,
  plans,
  isFrozenContext = true
}) => {
  const paidPlans = plans.filter(
    (p) => p.isActive && p.id !== 'trial_7d' && p.billingType !== 'gratis_7d'
  );

  const currency = business.currency === 'BRL' ? 'BRL' : 'EUR';

  if (paidPlans.length === 0) {
    const fallbackMsg = `Olá! O período de teste de 7 dias da loja ${business.name} terminou. Gostaria de saber os planos disponíveis para ativar o meu painel.`;
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-center space-y-4">
        <p className="text-sm text-slate-600">
          Contacte o administrador da plataforma para escolher o plano ideal para o seu estabelecimento.
        </p>
        <a
          href={buildSuperAdminWhatsAppUrl(fallbackMsg)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 py-2.5 px-5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition min-h-[44px]"
        >
          <MessageCircle className="w-4 h-4" strokeWidth={1.75} />
          <span>Falar no WhatsApp</span>
        </a>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {paidPlans.map((plan) => {
        const displayPrice = formatPlanPriceDisplay(plan, currency);
        const whatsappMsg = isFrozenContext
          ? `Olá! O meu período de teste de 7 dias da loja ${business.name} terminou. Quero ativar o ${plan.name} (${displayPrice}) para descongelar o meu painel.`
          : `Olá! Estou a utilizar o período de teste na loja ${business.name} e quero ativar o ${plan.name} (${displayPrice}).`;

        const whatsappHref = buildSuperAdminWhatsAppUrl(whatsappMsg);

        return (
          <div
            key={plan.id}
            className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-5 hover:border-slate-300 transition"
          >
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="text-xs font-medium text-slate-500">
                  {formatPlanBillingLabel(plan.billingType)}
                  {plan.durationDays ? ` · ${plan.durationDays} dias` : ''}
                </div>
                <h3 className="text-base font-bold text-slate-900">{plan.name}</h3>
                {plan.description && (
                  <p className="text-xs text-slate-500 leading-relaxed">{plan.description}</p>
                )}
              </div>

              <div className="pt-1 pb-3 border-b border-slate-100">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                    {Number(plan.priceEur || 0).toFixed(0)}€
                  </span>
                  <span className="text-xs text-slate-500">
                    {plan.billingType === 'mensal'
                      ? '/mês'
                      : plan.billingType === 'anual'
                      ? '/ano'
                      : 'único'}
                  </span>
                </div>
                {plan.priceBrl > 0 && (
                  <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    Brasil: R$ {Number(plan.priceBrl).toFixed(0)}
                  </div>
                )}
              </div>

              <ul className="space-y-2">
                {(plan.features || []).map((feat, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-slate-600">
                    <Check
                      className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5"
                      strokeWidth={2}
                    />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition flex items-center justify-center gap-2 min-h-[44px]"
            >
              <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
              <span>Ativar {plan.name}</span>
            </a>
          </div>
        );
      })}
    </div>
  );
};

interface TrialFrozenScreenProps {
  business: Business;
  plans: Plan[];
  isExpiredTrial: boolean;
  onRefreshStatus: () => void;
  onSignOut: () => void;
}

export const TrialFrozenScreen: React.FC<TrialFrozenScreenProps> = ({
  business,
  plans,
  isExpiredTrial,
  onRefreshStatus,
  onSignOut
}) => {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-8 px-4 sm:px-6 overflow-x-hidden">
      <div className="max-w-4xl w-full mx-auto space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
          {/* Top Identification */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="flex items-center gap-3.5 min-w-0">
              <BusinessLogo
                url={business.logoUrl}
                name={business.name}
                size="md"
                rounded="rounded-xl"
                className="shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                  <Lock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span>
                    {isExpiredTrial ? 'Período de teste de 7 dias terminado' : 'Painel temporariamente congelado'}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 truncate mt-0.5">
                  {business.name}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRefreshStatus}
                className="py-2 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition inline-flex items-center gap-1.5 min-h-[40px] cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Verificar ativação</span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="py-2 px-3 text-slate-500 hover:text-slate-800 hover:bg-slate-100 text-xs font-medium rounded-xl transition inline-flex items-center gap-1.5 min-h-[40px] cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Sair</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-slate-900">
              Escolha o seu Plano para descongelar o painel
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-2xl">
              Todos os seus dados, clientes, avaliações e configurações continuam guardados em segurança. Selecione abaixo o plano pretendido para ativar imediatamente via WhatsApp com a nossa equipa.
            </p>
          </div>

          <PlansListGrid business={business} plans={plans} isFrozenContext={true} />
        </div>
      </div>
    </div>
  );
};

interface TrialPlansModalProps {
  business: Business;
  plans: Plan[];
  daysRemaining: number;
  onClose: () => void;
}

export const TrialPlansModal: React.FC<TrialPlansModalProps> = ({
  business,
  plans,
  daysRemaining,
  onClose
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-medium text-amber-700">
              Teste grátis ativo · {daysRemaining === 1 ? 'resta 1 dia' : `restam ${daysRemaining} dias`}
            </p>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              Planos disponíveis para {business.name}
            </h2>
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

        <PlansListGrid business={business} plans={plans} isFrozenContext={false} />
      </div>
    </div>
  );
};
