import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Phone,
  MessageCircle,
  UserCheck,
  Trash2,
  Loader2,
  X,
  AlertCircle
} from 'lucide-react';
import { RecoveryCase, RecoveryCaseStatus, Business } from '../../types';
import { updateRecoveryCaseStatus, deleteRecoveryCase } from '../../lib/dbService';

interface MerchantRecoveryProps {
  business: Business;
  recoveryCases: RecoveryCase[];
}

export const MerchantRecovery: React.FC<MerchantRecoveryProps> = ({
  business,
  recoveryCases
}) => {
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Delete modal & optimistic state
  const [caseToDelete, setCaseToDelete] = useState<RecoveryCase | null>(null);
  const [deleteLinkedReview, setDeleteLinkedReview] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [optimisticDeletedIds, setOptimisticDeletedIds] = useState<Set<string>>(new Set());
  const [feedbackToast, setFeedbackToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const visibleCases = recoveryCases.filter((c) => !optimisticDeletedIds.has(c.id));

  const statuses: { id: RecoveryCaseStatus | 'all'; label: string; color: string }[] = [
    { id: 'all', label: 'Todos os Casos', color: 'bg-slate-100 text-slate-800' },
    { id: 'novo', label: 'Novo', color: 'bg-rose-100 text-rose-800 border-rose-200' },
    { id: 'em_contacto', label: 'Em contacto', color: 'bg-amber-100 text-amber-800 border-amber-200' },
    { id: 'em_resolucao', label: 'Em resolução', color: 'bg-blue-100 text-blue-800 border-blue-200' },
    { id: 'resolvido', label: 'Resolvido', color: 'bg-teal-100 text-teal-800 border-teal-200' },
    { id: 'cliente_recuperado', label: 'Cliente recuperado', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
  ];

  const filteredCases = visibleCases.filter((c) => {
    if (selectedStatus === 'all') return true;
    return c.status === selectedStatus;
  });

  const handleStatusChange = async (caseId: string, newStatus: RecoveryCaseStatus, customerId?: string) => {
    setUpdatingId(caseId);
    try {
      await updateRecoveryCaseStatus(caseId, newStatus, undefined, customerId);
    } catch (err) {
      console.error('Error updating case status:', err);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleOpenDeleteModal = (c: RecoveryCase) => {
    setCaseToDelete(c);
    setDeleteLinkedReview(false);
  };

  const handleConfirmDeleteCase = async () => {
    if (!caseToDelete) return;
    setDeleting(true);
    setFeedbackToast(null);

    try {
      await deleteRecoveryCase(caseToDelete.id, {
        deleteLinkedReview,
        reviewId: caseToDelete.reviewId,
        feedbackId: caseToDelete.feedbackId
      });

      setOptimisticDeletedIds((prev) => {
        const next = new Set(prev);
        next.add(caseToDelete.id);
        return next;
      });
      setCaseToDelete(null);
      setDeleteLinkedReview(false);
      setFeedbackToast({
        type: 'success',
        message: 'Caso de recuperação excluído com sucesso.'
      });
      setTimeout(() => setFeedbackToast(null), 4000);
    } catch (err: any) {
      console.error('Error deleting recovery case:', err);
      setCaseToDelete(null);
      setFeedbackToast({
        type: 'error',
        message:
          err?.message ||
          'Não foi possível excluir o caso de recuperação no Supabase. Verifique as permissões (RLS).'
      });
    } finally {
      setDeleting(false);
    }
  };

  const getWhatsAppLink = (phone: string, customerName: string) => {
    const digits = (phone || '').replace(/\D/g, '');
    const cleanNumber = digits.length === 9 ? `351${digits}` : digits.length <= 11 && digits.length >= 10 ? `55${digits}` : digits;
    const msg = encodeURIComponent(
      `Olá ${customerName}, tudo bem? Aqui é da gerência de ${business.name}. Recebemos o seu feedback e gostaríamos muito de compreender como podemos resolver a situação e proporcionar-lhe uma excelente experiência.`
    );
    return cleanNumber ? `https://wa.me/${cleanNumber}?text=${msg}` : `https://wa.me/?text=${msg}`;
  };

  const formatDate = (isoStr?: string) => {
    if (!isoStr) return '-';
    try {
      return new Date(isoStr).toLocaleDateString('pt-PT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoStr;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            <span>Casos de Recuperação de Clientes</span>
          </h1>
          <p className="text-xs text-slate-500">
            Tickets criados automaticamente para avaliações de 1 a 3 estrelas. Contacte o cliente e reverta o descontentamento.
          </p>
        </div>

        {/* Quick summary pill */}
        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-2xl border border-slate-200 shadow-xs text-xs">
          <span className="font-semibold text-slate-600">Total:</span>
          <span className="font-bold text-slate-900">{visibleCases.length} casos</span>
          <span className="text-slate-300">|</span>
          <span className="text-emerald-600 font-bold">
            {visibleCases.filter((c) => c.status === 'cliente_recuperado').length} recuperados
          </span>
        </div>
      </div>

      {/* Feedback / RLS Error Toast Banner */}
      {feedbackToast && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-3 shadow-xs ${
            feedbackToast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackToast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedbackToast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackToast(null)}
            className="text-current opacity-60 hover:opacity-100 px-1 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 pt-1 scrollbar-none -mx-1 px-1">
        {statuses.map((s) => {
          const count =
            s.id === 'all'
              ? visibleCases.length
              : visibleCases.filter((c) => c.status === s.id).length;

          return (
            <button
              key={s.id}
              onClick={() => setSelectedStatus(s.id)}
              className={`py-2 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 min-h-[40px] cursor-pointer ${
                selectedStatus === s.id
                  ? 'bg-slate-900 text-white shadow-xs font-bold'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 active:bg-slate-100'
              }`}
            >
              <span>{s.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  selectedStatus === s.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Cases List */}
      <div className="space-y-4">
        {filteredCases.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-3xl border border-slate-200/80 shadow-xs">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
            <h3 className="text-sm font-bold text-slate-800">Nenhum caso com este estado</h3>
            <p className="text-xs text-slate-400 mt-1">
              Excelente! Todos os incidentes foram devidamente tratados ou não há registos com o filtro selecionado.
            </p>
          </div>
        ) : (
          filteredCases.map((c) => (
            <div
              key={c.id}
              className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs hover:border-slate-300 transition space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-black text-sm border border-rose-100 shrink-0">
                    {c.rating}★
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                      <span>{c.customerName}</span>
                      {c.customerPhone && (
                        <span className="text-xs font-normal text-slate-400">
                          • {c.customerPhone}
                        </span>
                      )}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Criado em {formatDate(c.createdAt)}
                      {c.resolvedAt && ` • Resolvido em ${formatDate(c.resolvedAt)}`}
                    </p>
                  </div>
                </div>

                {/* Status selector directly on card */}
                <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
                  <span className="text-xs text-slate-500 font-medium">Estado:</span>
                  <select
                    disabled={updatingId === c.id}
                    value={c.status}
                    onChange={(e) =>
                      handleStatusChange(c.id, e.target.value as RecoveryCaseStatus, c.customerId)
                    }
                    className="text-xs font-bold py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer min-h-[40px]"
                  >
                    <option value="novo">Novo</option>
                    <option value="em_contacto">Em contacto</option>
                    <option value="em_resolucao">Em resolução</option>
                    <option value="resolvido">Resolvido</option>
                    <option value="cliente_recuperado">Cliente recuperado</option>
                  </select>
                </div>
              </div>

              {/* Questions / Notes content */}
              <div className="bg-slate-50/70 p-3.5 rounded-2xl border border-slate-100 text-xs text-slate-700 space-y-1.5">
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  Relato do Cliente
                </span>
                <p className="whitespace-pre-line leading-relaxed text-slate-800">
                  {c.notes || 'Sem anotações detalhadas.'}
                </p>
              </div>

              {/* Action Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <a
                    href={getWhatsAppLink(c.customerPhone, c.customerName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-xs transition min-h-[44px]"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </a>

                  {c.customerPhone && (
                    <a
                      href={`tel:${c.customerPhone}`}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition min-h-[44px]"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Ligar</span>
                    </a>
                  )}
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  {c.status !== 'cliente_recuperado' && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(c.id, 'cliente_recuperado', c.customerId)}
                      className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 py-2.5 px-4 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded-xl text-xs transition border border-indigo-100 min-h-[44px] cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4 text-indigo-600" />
                      <span>Marcar como Recuperado</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleOpenDeleteModal(c)}
                    title="Excluir caso de recuperação"
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 text-red-500 hover:bg-red-50 border border-red-200 font-semibold rounded-xl text-xs transition min-h-[44px] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Excluir</span>
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Safety Confirmation Modal for Deleting a Recovery Case */}
      {caseToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => !deleting && setCaseToDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200/80 p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-red-50 text-red-600 border border-red-100 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Excluir Caso de Recuperação
                  </h2>
                  <p className="text-xs text-slate-500">Confirmação de segurança</p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setCaseToDelete(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              Tem a certeza que deseja excluir este caso de recuperação de{' '}
              <strong className="text-slate-900">{caseToDelete.customerName}</strong>? Esta ação não pode ser desfeita.
            </p>

            {(caseToDelete.reviewId || caseToDelete.feedbackId) && (
              <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deleteLinkedReview}
                  onChange={(e) => setDeleteLinkedReview(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-red-600 focus:ring-red-500"
                />
                <span className="text-xs text-slate-600 leading-snug">
                  Excluir também a avaliação/feedback associado a este caso (opcional — por padrão apaga apenas o caso)
                </span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setCaseToDelete(null)}
                className="py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDeleteCase}
                className="py-2.5 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-sm transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {deleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>A excluir...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Sim, Excluir Caso</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
