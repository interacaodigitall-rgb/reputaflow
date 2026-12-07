import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  Search,
  Filter,
  Star,
  Phone,
  Mail,
  MessageCircle,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  FileText,
  X,
  ChevronRight,
  Send,
  Trash2,
  Loader2
} from 'lucide-react';
import { Customer, Review, Feedback, RecoveryCase, Interaction, Business } from '../../types';
import {
  updateCustomer,
  addInteraction,
  deleteCustomer,
  deleteRecoveryCase,
  deleteFeedback,
  deleteReview
} from '../../lib/dbService';

interface MerchantCRMProps {
  business: Business;
  customers: Customer[];
  reviews: Review[];
  feedbackList: Feedback[];
  recoveryCases: RecoveryCase[];
  interactions: Interaction[];
}

type DeleteTarget =
  | { kind: 'customer'; item: Customer }
  | { kind: 'recovery_case'; item: RecoveryCase }
  | { kind: 'feedback'; item: Feedback }
  | { kind: 'review'; item: Review };

export const MerchantCRM: React.FC<MerchantCRMProps> = ({
  business,
  customers,
  reviews,
  feedbackList,
  recoveryCases,
  interactions
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  // New interaction form state
  const [interactionType, setInteractionType] = useState<Interaction['type']>('whatsapp');
  const [interactionSummary, setInteractionSummary] = useState('');
  const [interactionOutcome, setInteractionOutcome] = useState('');
  const [savingInteraction, setSavingInteraction] = useState(false);

  // Edit notes state
  const [editingNotes, setEditingNotes] = useState(false);
  const [customerNotes, setCustomerNotes] = useState('');

  // Deletion & feedback states
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deletedCustomerIds, setDeletedCustomerIds] = useState<Set<string>>(new Set());
  const [deletedCaseIds, setDeletedCaseIds] = useState<Set<string>>(new Set());
  const [deletedFeedbackIds, setDeletedFeedbackIds] = useState<Set<string>>(new Set());
  const [deletedReviewIds, setDeletedReviewIds] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const visibleCustomers = useMemo(
    () => customers.filter((c) => !deletedCustomerIds.has(c.id)),
    [customers, deletedCustomerIds]
  );

  // Filter options as per Section 5
  const filterOptions = [
    { id: 'all', label: 'Todas' },
    { id: '5_stars', label: '5 estrelas' },
    { id: '4_stars', label: '4 estrelas' },
    { id: '3_stars', label: '3 estrelas' },
    { id: '2_stars', label: '2 estrelas' },
    { id: '1_star', label: '1 estrela' },
    { id: 'pending', label: 'Pendentes' },
    { id: 'in_recovery', label: 'Em recuperação' },
    { id: 'resolved', label: 'Resolvidos' }
  ];

  // Filtered customers
  const filteredCustomers = useMemo(() => {
    return visibleCustomers.filter((c) => {
      // Search
      const matchesSearch =
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.phone.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.email && c.email.toLowerCase().includes(searchQuery.toLowerCase()));

      if (!matchesSearch) return false;

      // Filter
      if (activeFilter === 'all') return true;
      if (activeFilter === '5_stars') return Math.round(c.avgRating) === 5;
      if (activeFilter === '4_stars') return Math.round(c.avgRating) === 4;
      if (activeFilter === '3_stars') return Math.round(c.avgRating) === 3;
      if (activeFilter === '2_stars') return Math.round(c.avgRating) === 2;
      if (activeFilter === '1_star') return Math.round(c.avgRating) === 1;
      if (activeFilter === 'pending') {
        const hasPending = recoveryCases.some(
          (rc) =>
            !deletedCaseIds.has(rc.id) &&
            rc.customerId === c.id &&
            (rc.status === 'novo' || rc.status === 'em_contacto')
        );
        return hasPending || c.status === 'in_recovery';
      }
      if (activeFilter === 'in_recovery') return c.status === 'in_recovery';
      if (activeFilter === 'resolved') {
        return c.status === 'recovered' || c.status === 'active';
      }
      return true;
    });
  }, [visibleCustomers, searchQuery, activeFilter, recoveryCases, deletedCaseIds]);

  const handleOpenCustomer = (customer: Customer) => {
    setSelectedCustomer(customer);
    setCustomerNotes(customer.internalNotes || '');
    setEditingNotes(false);
  };

  const handleSaveNotes = async () => {
    if (!selectedCustomer) return;
    try {
      await updateCustomer(selectedCustomer.id, { internalNotes: customerNotes });
      setSelectedCustomer({ ...selectedCustomer, internalNotes: customerNotes });
      setEditingNotes(false);
    } catch (err) {
      console.error('Error saving customer notes:', err);
    }
  };

  const handleUpdateStatus = async (status: Customer['status']) => {
    if (!selectedCustomer) return;
    try {
      await updateCustomer(selectedCustomer.id, { status });
      setSelectedCustomer({ ...selectedCustomer, status });
    } catch (err) {
      console.error('Error updating customer status:', err);
    }
  };

  const handleAddInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || !interactionSummary.trim()) return;

    setSavingInteraction(true);
    try {
      await addInteraction({
        businessId: business.id,
        customerId: selectedCustomer.id,
        type: interactionType,
        summary: interactionSummary,
        outcome: interactionOutcome || undefined,
        staffEmail: 'gerente@reputaflow.com',
        staffName: 'Gerente ReputaFlow'
      });
      setInteractionSummary('');
      setInteractionOutcome('');
    } catch (err) {
      console.error('Error saving interaction:', err);
    } finally {
      setSavingInteraction(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setToast(null);

    try {
      if (deleteTarget.kind === 'customer') {
        const cust = deleteTarget.item;
        await deleteCustomer(cust.id, {
          businessId: business.id,
          customerPhone: cust.phone
        });
        setDeletedCustomerIds((prev) => new Set(prev).add(cust.id));
        setSelectedCustomer(null);
        setToast({
          type: 'success',
          message: `Cliente "${cust.name}" e respetivo histórico excluídos com sucesso.`
        });
      } else if (deleteTarget.kind === 'recovery_case') {
        const rc = deleteTarget.item;
        await deleteRecoveryCase(rc.id);
        setDeletedCaseIds((prev) => new Set(prev).add(rc.id));
        setToast({
          type: 'success',
          message: 'Caso de recuperação excluído com sucesso.'
        });
      } else if (deleteTarget.kind === 'feedback') {
        const fb = deleteTarget.item;
        await deleteFeedback(fb.id);
        setDeletedFeedbackIds((prev) => new Set(prev).add(fb.id));
        setToast({
          type: 'success',
          message: 'Feedback excluído com sucesso.'
        });
      } else if (deleteTarget.kind === 'review') {
        const rev = deleteTarget.item;
        await deleteReview(rev.id);
        setDeletedReviewIds((prev) => new Set(prev).add(rev.id));
        setToast({
          type: 'success',
          message: 'Avaliação excluída com sucesso.'
        });
      }

      setDeleteTarget(null);
      setTimeout(() => setToast(null), 4500);
    } catch (err: any) {
      console.error('CRM delete error:', err);
      setDeleteTarget(null);
      setToast({
        type: 'error',
        message:
          err?.message ||
          'Erro ao excluir o registo no Supabase. Verifique as políticas de segurança (RLS).'
      });
    } finally {
      setDeleting(false);
    }
  };

  // Helper to match customer records cleanly (without matching empty phones across anonymous customers)
  const matchesSelectedCustomer = (record: {
    customerId?: string;
    customerPhone?: string;
    customerName?: string;
  }) => {
    if (!selectedCustomer) return false;
    if (record.customerId && record.customerId === selectedCustomer.id) return true;
    const selPhone = (selectedCustomer.phone || '').trim();
    const recPhone = (record.customerPhone || '').trim();
    if (selPhone && recPhone && selPhone === recPhone) return true;
    if (!selPhone && !recPhone && record.customerName && record.customerName === selectedCustomer.name) {
      return true;
    }
    return false;
  };

  // Get customer specific data for drawer
  const customerReviews = useMemo(() => {
    if (!selectedCustomer) return [];
    return reviews.filter(
      (r) => !deletedReviewIds.has(r.id) && matchesSelectedCustomer(r)
    );
  }, [selectedCustomer, reviews, deletedReviewIds]);

  const customerFeedbacks = useMemo(() => {
    if (!selectedCustomer) return [];
    return feedbackList.filter(
      (f) => !deletedFeedbackIds.has(f.id) && matchesSelectedCustomer(f)
    );
  }, [selectedCustomer, feedbackList, deletedFeedbackIds]);

  const customerInteractions = useMemo(() => {
    if (!selectedCustomer) return [];
    return interactions.filter((i) => i.customerId === selectedCustomer.id);
  }, [selectedCustomer, interactions]);

  const customerRecoveryCases = useMemo(() => {
    if (!selectedCustomer) return [];
    return recoveryCases.filter(
      (rc) => !deletedCaseIds.has(rc.id) && matchesSelectedCustomer(rc)
    );
  }, [selectedCustomer, recoveryCases, deletedCaseIds]);

  // Clean phone number for WhatsApp Web link
  const getWhatsAppLink = (phone: string) => {
    const digits = (phone || '').replace(/\D/g, '');
    const cleanNumber = digits.length === 9 ? `351${digits}` : digits.length <= 11 && digits.length >= 10 ? `55${digits}` : digits;
    return cleanNumber ? `https://wa.me/${cleanNumber}` : 'https://wa.me/';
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

  const getDeleteModalCopy = (target: DeleteTarget) => {
    if (target.kind === 'customer') {
      return {
        title: 'Excluir Cliente',
        description: `Deseja excluir o cliente ${target.item.name} e o seu histórico do CRM? Esta ação não pode ser desfeita.`,
        confirmLabel: 'Sim, Excluir Cliente'
      };
    }
    if (target.kind === 'recovery_case') {
      return {
        title: 'Excluir Caso de Recuperação',
        description: `Tem a certeza que deseja excluir este caso de recuperação (${target.item.rating}★) de ${target.item.customerName}? Esta ação não pode ser desfeita.`,
        confirmLabel: 'Sim, Excluir Caso'
      };
    }
    if (target.kind === 'feedback') {
      return {
        title: 'Excluir Feedback',
        description: `Tem a certeza que deseja excluir este feedback (${target.item.rating}★) do histórico do cliente? Esta ação não pode ser desfeita.`,
        confirmLabel: 'Sim, Excluir Feedback'
      };
    }
    return {
      title: 'Excluir Avaliação',
      description: `Tem a certeza que deseja excluir esta avaliação (${target.item.rating}★) do histórico do cliente? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Sim, Excluir Avaliação'
    };
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-600" />
              <span>CRM de Clientes</span>
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold border border-slate-200">
              {visibleCustomers.length}{' '}
              {visibleCustomers.length === 1 ? 'cliente' : 'clientes'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Base completa de contactos, histórico de avaliações e acompanhamento de relacionamento
          </p>
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Pesquisar por nome, telefone ou e-mail..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:ring-2 focus:ring-indigo-500 outline-none transition"
          />
        </div>
      </div>

      {/* Main Toast / RLS Error Alert */}
      {toast && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-3 shadow-xs ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-current opacity-60 hover:opacity-100 px-1 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Filters Pills (Section 5) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 pt-1 scrollbar-none -mx-1 px-1">
        <div className="text-slate-400 text-xs flex items-center gap-1 mr-1 shrink-0">
          <Filter className="w-3.5 h-3.5" />
          <span className="font-bold text-slate-500 text-xs">Filtros:</span>
        </div>
        {filterOptions.map((f) => (
          <button
            key={f.id}
            onClick={() => setActiveFilter(f.id)}
            className={`py-2 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap transition min-h-[40px] flex items-center justify-center cursor-pointer ${
              activeFilter === f.id
                ? 'bg-indigo-600 text-white shadow-xs font-bold'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 active:bg-slate-100'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Customers List: Mobile Card View (md:hidden) & Desktop Table View (hidden md:block) */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        {filteredCustomers.length === 0 ? (
          <div className="text-center py-12 px-4">
            <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">Nenhum cliente encontrado</p>
            <p className="text-xs text-slate-400 mt-1">
              Ajuste os filtros ou aguarde a primeira avaliação de clientes através do QR Code.
            </p>
          </div>
        ) : (
          <>
            {/* 1. MOBILE RESPONSIVE CARDS (No horizontal scroll, fully fitted) */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredCustomers.map((cust) => {
                const statusBadge =
                  cust.status === 'in_recovery'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : cust.status === 'recovered'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : cust.status === 'churned'
                    ? 'bg-slate-100 text-slate-600 border-slate-200'
                    : 'bg-blue-50 text-blue-700 border-blue-200';

                const statusLabel =
                  cust.status === 'in_recovery'
                    ? 'Em Recuperação'
                    : cust.status === 'recovered'
                    ? 'Recuperado'
                    : cust.status === 'churned'
                    ? 'Inativo'
                    : 'Ativo';

                return (
                  <div
                    key={cust.id}
                    onClick={() => handleOpenCustomer(cust)}
                    className="p-4 hover:bg-slate-50/80 active:bg-slate-100 transition cursor-pointer space-y-3"
                  >
                    {/* Top Row: Name, Avatar & Status Badge */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-2xl bg-indigo-50 text-indigo-700 font-black flex items-center justify-center text-sm shrink-0 border border-indigo-100">
                          {cust.name.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-sm text-slate-900 truncate">
                            {cust.name}
                          </h4>
                          <div className="flex items-center gap-1.5 text-xs text-slate-500">
                            <span className="flex items-center gap-1 text-slate-700 font-medium">
                              <Phone className="w-3 h-3 text-slate-400" />
                              {cust.phone || 'Sem telefone'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold border shrink-0 ${statusBadge}`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    {/* Middle Row: Rating & Date Info */}
                    <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-xl text-xs text-slate-600">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                        <span>{cust.avgRating}★</span>
                        <span className="text-[11px] font-normal text-slate-400">
                          ({cust.reviewsCount} {cust.reviewsCount === 1 ? 'avaliação' : 'avaliações'})
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {formatDate(cust.lastReviewAt)}
                      </span>
                    </div>

                    {/* Bottom Row: Actions */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-0.5">
                      <a
                        href={getWhatsAppLink(cust.phone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="w-full sm:flex-1 py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 border border-emerald-200/60 transition min-h-[44px]"
                      >
                        <MessageCircle className="w-4 h-4 text-emerald-600" />
                        <span>WhatsApp</span>
                      </a>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenCustomer(cust);
                        }}
                        className="w-full sm:flex-1 py-2.5 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 border border-indigo-200/60 transition min-h-[44px]"
                      >
                        <span>Ver Histórico Completo</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 2. DESKTOP TABLE VIEW (For larger screens) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50/80 border-b border-slate-100 uppercase tracking-wider text-[10px] text-slate-500 font-semibold">
                  <tr>
                    <th className="py-3.5 px-4">Cliente</th>
                    <th className="py-3.5 px-4">Contacto</th>
                    <th className="py-3.5 px-4">Média / Avaliações</th>
                    <th className="py-3.5 px-4">Última Avaliação</th>
                    <th className="py-3.5 px-4">Última Interação</th>
                    <th className="py-3.5 px-4">Estado</th>
                    <th className="py-3.5 px-4 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCustomers.map((cust) => {
                    const statusBadge =
                      cust.status === 'in_recovery'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : cust.status === 'recovered'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : cust.status === 'churned'
                        ? 'bg-slate-100 text-slate-600 border-slate-200'
                        : 'bg-blue-50 text-blue-700 border-blue-200';

                    const statusLabel =
                      cust.status === 'in_recovery'
                        ? 'Em Recuperação'
                        : cust.status === 'recovered'
                        ? 'Recuperado'
                        : cust.status === 'churned'
                        ? 'Inativo'
                        : 'Ativo';

                    return (
                      <tr
                        key={cust.id}
                        onClick={() => handleOpenCustomer(cust)}
                        className="hover:bg-slate-50/80 cursor-pointer transition"
                      >
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-slate-100 text-indigo-700 font-bold flex items-center justify-center text-xs">
                              {cust.name.slice(0, 1).toUpperCase()}
                            </div>
                            <span>{cust.name}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="space-y-0.5">
                            <div className="font-medium text-slate-800 flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400" />
                              <span>{cust.phone || 'Sem telefone'}</span>
                            </div>
                            {cust.email && (
                              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                                <Mail className="w-3 h-3 text-slate-400" />
                                <span>{cust.email}</span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5 font-bold text-slate-800">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            <span>{cust.avgRating}★</span>
                            <span className="text-[11px] font-normal text-slate-400">
                              ({cust.reviewsCount} {cust.reviewsCount === 1 ? 'avaliação' : 'avaliações'})
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-500">
                          {formatDate(cust.lastReviewAt)}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500">
                          {formatDate(cust.lastInteractionAt)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${statusBadge}`}
                          >
                            {statusLabel}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenCustomer(cust);
                            }}
                            className="py-1 px-2.5 rounded-lg text-xs font-semibold text-indigo-600 hover:bg-indigo-50 transition inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>Detalhes</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Customer Full Details Drawer Modal */}
      <AnimatePresence>
        {selectedCustomer && (
          <div
            className="fixed inset-0 z-50 flex justify-end bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setSelectedCustomer(null)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg bg-white h-full shadow-2xl flex flex-col justify-between overflow-y-auto"
            >
              {/* Drawer Header */}
              <div className="p-4 sm:p-6 border-b border-slate-100 flex items-start justify-between bg-slate-50/50 sticky top-0 z-10">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-slate-900">
                      {selectedCustomer.name}
                    </h2>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
                      {selectedCustomer.avgRating}★
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1 font-medium text-slate-700">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />{' '}
                      {selectedCustomer.phone || 'Sem telefone'}
                    </span>
                    {selectedCustomer.email && (
                      <span className="flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5 text-slate-400" /> {selectedCustomer.email}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => setSelectedCustomer(null)}
                  aria-label="Fechar Gaveta"
                  className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-200/60 transition min-w-[44px] min-h-[44px] flex items-center justify-center -mr-1 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Content */}
              <div className="p-4 sm:p-6 space-y-5 flex-1">
                {/* Inline Drawer Error/Success Alert */}
                {toast && (
                  <div
                    className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
                      toast.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {toast.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      )}
                      <span>{toast.message}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setToast(null)}
                      className="text-current opacity-60 hover:opacity-100 px-1 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {/* Quick Actions (WhatsApp & Status) */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 bg-indigo-50/80 rounded-2xl border border-indigo-100">
                  <a
                    href={getWhatsAppLink(selectedCustomer.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto flex items-center justify-center gap-2 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition min-h-[44px]"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Conversar no WhatsApp</span>
                  </a>

                  <div className="flex items-center justify-between sm:justify-end gap-2 text-xs">
                    <span className="text-slate-600 font-semibold">Estado:</span>
                    <select
                      value={selectedCustomer.status}
                      onChange={(e) => handleUpdateStatus(e.target.value as Customer['status'])}
                      className="bg-white border border-slate-200 text-slate-800 text-xs font-bold rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500 min-h-[40px]"
                    >
                      <option value="active">Ativo</option>
                      <option value="in_recovery">Em Recuperação</option>
                      <option value="recovered">Cliente Recuperado</option>
                      <option value="churned">Inativo / Churned</option>
                    </select>
                  </div>
                </div>

                {/* Internal Notes */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Observações Internas</span>
                    </label>
                    {!editingNotes ? (
                      <button
                        onClick={() => setEditingNotes(true)}
                        className="text-[11px] text-indigo-600 hover:underline font-semibold cursor-pointer"
                      >
                        Editar Notas
                      </button>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          onClick={handleSaveNotes}
                          className="text-[11px] text-emerald-600 font-bold cursor-pointer"
                        >
                          Guardar
                        </button>
                        <button
                          onClick={() => setEditingNotes(false)}
                          className="text-[11px] text-slate-400 cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>

                  {editingNotes ? (
                    <textarea
                      rows={3}
                      value={customerNotes}
                      onChange={(e) => setCustomerNotes(e.target.value)}
                      placeholder="Adicione preferências do cliente, acordos feitos ou alertas..."
                      className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-600 italic">
                      {selectedCustomer.internalNotes || 'Nenhuma observação interna registada ainda.'}
                    </div>
                  )}
                </div>

                {/* Recovery Cases List (with individual Trash2 delete button) */}
                {customerRecoveryCases.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Casos de Recuperação ({customerRecoveryCases.length})
                    </h3>
                    <div className="space-y-2">
                      {customerRecoveryCases.map((rc) => (
                        <div
                          key={rc.id}
                          className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-xs space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-amber-900 flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>Caso de Recuperação ({rc.rating}★)</span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="capitalize px-2 py-0.5 rounded bg-amber-200 text-amber-900 font-bold text-[10px]">
                                {rc.status.replace('_', ' ')}
                              </span>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget({ kind: 'recovery_case', item: rc })}
                                title="Excluir este caso de recuperação"
                                className="p-1.5 rounded-lg text-red-500 hover:bg-red-100/80 transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <p className="text-amber-800 text-[11px] leading-relaxed whitespace-pre-line">
                            {rc.notes}
                          </p>
                          <p className="text-[10px] text-amber-700/75">
                            {formatDate(rc.createdAt)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Individual Reviews List (with Trash2 delete button per item) */}
                {customerReviews.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Avaliações Registadas ({customerReviews.length})
                    </h3>
                    <div className="space-y-2">
                      {customerReviews.map((rev) => (
                        <div
                          key={rev.id}
                          className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 font-bold text-[11px] shrink-0">
                              <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                              {rev.rating}★
                            </span>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-800 truncate">
                                Via {rev.channel.toUpperCase()}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {formatDate(rev.createdAt)}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ kind: 'review', item: rev })}
                            title="Excluir esta avaliação"
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 border border-transparent hover:border-red-200 transition cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Feedbacks History (with Trash2 delete button per item) */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Histórico de Feedbacks ({customerFeedbacks.length})
                  </h3>
                  {customerFeedbacks.length === 0 ? (
                    <p className="text-xs text-slate-400 italic">Nenhum feedback detalhado de 1-3 estrelas.</p>
                  ) : (
                    <div className="space-y-2">
                      {customerFeedbacks.map((f) => (
                        <div key={f.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs space-y-1">
                          <div className="flex justify-between items-center text-[10px] text-slate-400">
                            <span>{formatDate(f.createdAt)}</span>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-rose-600">{f.rating}★</span>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget({ kind: 'feedback', item: f })}
                                title="Excluir este feedback"
                                className="p-1 rounded-md text-red-500 hover:bg-red-100/70 transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <p className="font-semibold text-slate-800">"{f.question1}"</p>
                          {f.question2 && (
                            <p className="text-slate-500 text-[11px]">Melhoria: {f.question2}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Interactions History & Logger */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Histórico de Contactos ({customerInteractions.length})
                  </h3>

                  {/* Add Interaction Form */}
                  <form onSubmit={handleAddInteraction} className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-700">Registar Novo Contacto</span>
                      <select
                        value={interactionType}
                        onChange={(e) => setInteractionType(e.target.value as Interaction['type'])}
                        className="text-xs bg-white border border-slate-200 rounded-lg px-2 py-0.5 font-medium"
                      >
                        <option value="whatsapp">WhatsApp</option>
                        <option value="call">Chamada Telefónica</option>
                        <option value="email">E-mail</option>
                        <option value="note">Anotação Interna</option>
                      </select>
                    </div>

                    <input
                      type="text"
                      required
                      placeholder="Resumo do contacto (ex: Ligámos e oferecemos cortesia)..."
                      value={interactionSummary}
                      onChange={(e) => setInteractionSummary(e.target.value)}
                      className="w-full text-xs p-2 rounded-lg border border-slate-200 bg-white outline-none focus:ring-1 focus:ring-indigo-500"
                    />

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Resultado / Resposta do cliente (opcional)..."
                        value={interactionOutcome}
                        onChange={(e) => setInteractionOutcome(e.target.value)}
                        className="flex-1 text-xs p-2 rounded-lg border border-slate-200 bg-white outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                      <button
                        type="submit"
                        disabled={savingInteraction}
                        className="py-2 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        <span>Registar</span>
                      </button>
                    </div>
                  </form>

                  {/* Interactions List */}
                  <div className="space-y-2 pt-1">
                    {customerInteractions.map((item) => (
                      <div key={item.id} className="p-3 bg-white border border-slate-200 rounded-xl text-xs space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span className="capitalize font-bold text-indigo-700">{item.type}</span>
                          <span>{formatDate(item.createdAt)}</span>
                        </div>
                        <p className="text-slate-800 font-medium">{item.summary}</p>
                        {item.outcome && (
                          <p className="text-emerald-700 font-semibold text-[11px]">
                            Resultado: {item.outcome}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3 sticky bottom-0">
                <button
                  type="button"
                  onClick={() => setDeleteTarget({ kind: 'customer', item: selectedCustomer })}
                  className="py-2 px-3.5 rounded-xl text-red-600 hover:bg-red-50 border border-red-200 font-bold text-xs transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Excluir Cliente</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  className="py-2 px-4 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold rounded-xl text-xs transition cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Safety Confirmation Modal for Deleting Customer or Individual Records */}
      {deleteTarget && (() => {
        const copy = getDeleteModalCopy(deleteTarget);
        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-4"
            onClick={() => !deleting && setDeleteTarget(null)}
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
                    <h2 className="text-base font-bold text-slate-900">{copy.title}</h2>
                    <p className="text-xs text-slate-500">Confirmação de segurança</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {copy.description}
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs transition cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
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
                      <span>{copy.confirmLabel}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
