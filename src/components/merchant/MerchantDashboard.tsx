import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Star,
  Users,
  AlertCircle,
  CheckCircle,
  TrendingUp,
  PhoneCall,
  QrCode,
  Copy,
  Check,
  MessageSquare,
  ArrowUpRight,
  ShieldCheck
} from 'lucide-react';
import { Business, Review, Customer, RecoveryCase, Feedback } from '../../types';
import { getMerchantReviewUrl } from '../../lib/urlHelper';
import { BusinessLogo } from '../common/BusinessLogo';

interface MerchantDashboardProps {
  business: Business;
  reviews: Review[];
  customers: Customer[];
  recoveryCases: RecoveryCase[];
  feedbackList: Feedback[];
  onNavigate: (tab: string) => void;
  onOpenQrModal: () => void;
  onOpenReviewPreview: () => void;
}

export const MerchantDashboard: React.FC<MerchantDashboardProps> = ({
  business,
  reviews,
  recoveryCases,
  onNavigate,
  onOpenQrModal
}) => {
  const [copiedLink, setCopiedLink] = useState(false);

  // Compute Dashboard Metrics
  const stats = useMemo(() => {
    const totalReviews = reviews.length;
    const avgRating =
      totalReviews > 0
        ? Number((reviews.reduce((acc, r) => acc + r.rating, 0) / totalReviews).toFixed(1))
        : 0;
    const avgRatingFormatted = totalReviews > 0 ? avgRating.toFixed(1) : '0.0';

    const lowRatingReviews = reviews.filter((r) => r.rating <= 3).length;
    const pendingCases = recoveryCases.filter(
      (c) => c.status === 'novo' || c.status === 'em_contacto' || c.status === 'em_resolucao'
    ).length;

    const resolvedCases = recoveryCases.filter(
      (c) => c.status === 'resolvido' || c.status === 'cliente_recuperado'
    ).length;

    const recoveryRate =
      recoveryCases.length > 0
        ? Math.round((resolvedCases / recoveryCases.length) * 100)
        : totalReviews > 0
        ? 100
        : 0;

    const contactedClients = recoveryCases.filter((c) => c.status !== 'novo').length;

    const starCounts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviews.forEach((r) => {
      if (starCounts[r.rating] !== undefined) {
        starCounts[r.rating]++;
      }
    });

    return {
      totalReviews,
      avgRating,
      avgRatingFormatted,
      lowRatingReviews,
      pendingCases,
      resolvedCases,
      recoveryRate,
      contactedClients,
      starCounts
    };
  }, [reviews, recoveryCases]);

  const publicReviewUrl = getMerchantReviewUrl(business);

  const handleCopyLink = () => {
    try {
      navigator.clipboard.writeText(publicReviewUrl);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Single Clean Executive Top Card (No duplicate QR/Link cards) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <BusinessLogo
              url={business.logoUrl}
              name={business.name}
              size="lg"
              rounded="rounded-2xl"
              className="w-14 h-14 sm:w-16 sm:h-16 border border-slate-200 shrink-0"
            />
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="truncate">{business.category || 'Espaço Comercial'}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Ativo
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight truncate">
                {business.name}
              </h1>
              <p className="text-xs text-slate-500 hidden sm:block">
                Acompanhe avaliações em tempo real e recupere clientes antes de irem para o Google.
              </p>
            </div>
          </div>

          {/* 2 Side-by-Side Primary Actions */}
          <div className="grid grid-cols-2 sm:flex items-center gap-2.5 shrink-0 w-full md:w-auto">
            <button
              type="button"
              onClick={onOpenQrModal}
              className="flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-xs transition min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>QR Code</span>
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className={`flex items-center justify-center gap-2 py-2.5 px-4 font-semibold rounded-xl text-xs border transition min-h-[44px] cursor-pointer whitespace-nowrap ${
                copiedLink
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              {copiedLink ? (
                <>
                  <Check className="w-4 h-4 shrink-0" strokeWidth={2} />
                  <span>Link Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span>Copiar Link</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Subtle status line for new accounts with 0 reviews (no duplicate buttons) */}
        {stats.totalReviews === 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100 text-xs text-slate-500">
            O painel está pronto. Partilhe o QR Code ou o link de avaliação no balcão para começar a receber métricas em tempo real.
          </div>
        )}
      </div>

      {/* Primary KPI Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {/* 1. Total Reviews */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
              Avaliações
            </span>
            <Users className="w-4 h-4 text-slate-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{stats.totalReviews}</div>
          <div className="text-[11px] text-slate-400 mt-1">Registadas</div>
        </div>

        {/* 2. Average Stars */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
              Média
            </span>
            <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{stats.avgRatingFormatted}</span>
            <span className="text-xs text-slate-400 font-medium">/ 5.0</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Satisfação geral</div>
        </div>

        {/* 3. Avaliações 1-3 estrelas */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
              Notas 1–3
            </span>
            <MessageSquare className="w-4 h-4 text-rose-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{stats.lowRatingReviews}</div>
          <div className="text-[11px] text-slate-400 mt-1">Feedback privado</div>
        </div>

        {/* 4. Casos pendentes */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
              Pendentes
            </span>
            <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-amber-600 tabular-nums">{stats.pendingCases}</div>
          <div className="text-[11px] text-amber-700 font-medium mt-1">Aguardam atenção</div>
        </div>

        {/* 5. Casos resolvidos */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
              Resolvidos
            </span>
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-emerald-600 tabular-nums">{stats.resolvedCases}</div>
          <div className="text-[11px] text-slate-400 mt-1">Recuperados</div>
        </div>

        {/* 6. Taxa de recuperação */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
              Recuperação
            </span>
            <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{stats.recoveryRate}%</div>
          <div className="text-[11px] text-emerald-700 font-medium mt-1">Eficácia</div>
        </div>

        {/* 7. Clientes contactados */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
              Contactados
            </span>
            <PhoneCall className="w-4 h-4 text-blue-600 shrink-0" strokeWidth={1.75} />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{stats.contactedClients}</div>
          <div className="text-[11px] text-slate-400 mt-1">Em acompanhamento</div>
        </div>
      </div>

      {/* Main Insights & Visual Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Star Rating Distribution */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 lg:col-span-2">
          <div className="flex items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-bold text-slate-900">Distribuição de Avaliações</h2>
              <p className="text-xs text-slate-500">Divisão quantitativa das notas recebidas pelos clientes</p>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 bg-slate-100 text-slate-600 rounded-lg tabular-nums shrink-0">
              {stats.totalReviews} votos
            </span>
          </div>

          <div className="space-y-3.5">
            {[5, 4, 3, 2, 1].map((stars) => {
              const count = stats.starCounts[stars] || 0;
              const percentage = stats.totalReviews > 0 ? Math.round((count / stats.totalReviews) * 100) : 0;
              const barColor =
                stars === 5
                  ? 'bg-emerald-500'
                  : stars === 4
                  ? 'bg-blue-500'
                  : stars === 3
                  ? 'bg-amber-400'
                  : 'bg-rose-500';

              return (
                <div key={stars} className="flex items-center gap-3 text-xs">
                  <div className="flex items-center gap-1 w-10 text-slate-600 font-semibold tabular-nums">
                    <span>{stars}</span>
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" strokeWidth={1.75} />
                  </div>
                  <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${percentage}%` }}
                      transition={{ duration: 0.5, ease: 'easeOut' }}
                      className={`h-full rounded-full ${barColor}`}
                    />
                  </div>
                  <div className="w-20 text-right text-slate-500 font-medium tabular-nums">
                    <span className="font-bold text-slate-800">{count}</span> ({percentage}%)
                  </div>
                </div>
              );
            })}
          </div>

          {/* Strategic Insight */}
          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-600">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" strokeWidth={1.75} />
              <span>
                <strong className="tabular-nums">{stats.starCounts[5]} clientes 5 estrelas</strong> foram convidados para avaliação no Google.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reviews')}
              className="text-slate-900 hover:text-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer self-start sm:self-auto"
            >
              <span>Ver todas as avaliações</span>
              <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Priority Action Card: Immediate Recovery Cases */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-slate-900">Casos a Recuperar</h2>
              {stats.pendingCases > 0 && (
                <span className="px-2.5 py-0.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-xs font-semibold tabular-nums">
                  {stats.pendingCases} pendentes
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Clientes que avaliaram de 1 a 3 estrelas e aguardam resposta da gerência.
            </p>

            {recoveryCases.filter((c) => c.status === 'novo' || c.status === 'em_contacto').length === 0 ? (
              <div className="text-center py-8 px-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                <CheckCircle className="w-7 h-7 text-emerald-500 mx-auto mb-2" strokeWidth={1.75} />
                <p className="text-xs font-semibold text-slate-700">Tudo sob controlo</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Não há casos pendentes no momento.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {recoveryCases
                  .filter((c) => c.status === 'novo' || c.status === 'em_contacto')
                  .slice(0, 3)
                  .map((c) => (
                    <div
                      key={c.id}
                      className="p-3.5 bg-slate-50 hover:bg-slate-100/70 rounded-xl border border-slate-200/70 transition"
                    >
                      <div className="flex items-center justify-between text-xs mb-1 gap-2">
                        <span className="font-bold text-slate-800 truncate">{c.customerName}</span>
                        <div className="flex items-center gap-0.5 shrink-0 tabular-nums">
                          <Star className="w-3 h-3 fill-rose-500 text-rose-500" />
                          <span className="font-bold text-rose-600">{c.rating}</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                        {c.notes?.replace('Q1: ', '') || 'Feedback recebido'}
                      </p>
                      <div className="mt-2 flex items-center justify-between text-[11px] pt-1.5 border-t border-slate-200/50 gap-2">
                        <span className="text-slate-600 font-medium truncate">{c.customerPhone}</span>
                        <span className="capitalize px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/80 font-semibold text-[10px] shrink-0">
                          {c.status.replace('_', ' ')}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('recovery')}
            className="w-full mt-4 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-900 font-semibold rounded-xl text-xs transition flex items-center justify-center gap-1.5 min-h-[42px] cursor-pointer"
          >
            <span>Gerir Todos os Casos</span>
            <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );
};
