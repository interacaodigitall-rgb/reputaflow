import React, { useState } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Check,
  X,
  Save,
  Loader2,
  AlertTriangle
} from 'lucide-react';
import { Plan, PlanBillingType } from '../../types';
import {
  savePlan,
  deletePlan,
  formatPlanBillingLabel
} from '../../lib/dbService';

interface SaasPlansManagerProps {
  plans: Plan[];
  onPlansUpdated: (plans: Plan[]) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

export const SaasPlansManager: React.FC<SaasPlansManagerProps> = ({
  plans,
  onPlansUpdated,
  onNotify
}) => {
  const [showModal, setShowModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [planToDelete, setPlanToDelete] = useState<Plan | null>(null);

  // Form states
  const [planId, setPlanId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priceEur, setPriceEur] = useState<string>('0');
  const [priceBrl, setPriceBrl] = useState<string>('0');
  const [billingType, setBillingType] = useState<PlanBillingType>('unico');
  const [durationDays, setDurationDays] = useState<string>('');
  const [featuresText, setFeaturesText] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState<string>('10');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingPlan(null);
    setPlanId('');
    setName('');
    setDescription('');
    setPriceEur('99');
    setPriceBrl('490');
    setBillingType('mensal');
    setDurationDays('');
    setFeaturesText('Filtro Inteligente 1-5 Estrelas\nPainel CRM de Clientes\nCasos de Recuperação');
    setIsActive(true);
    setSortOrder(String(plans.length + 1));
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (plan: Plan) => {
    setEditingPlan(plan);
    setPlanId(plan.id);
    setName(plan.name);
    setDescription(plan.description || '');
    setPriceEur(String(plan.priceEur ?? plan.price ?? 0));
    setPriceBrl(String(plan.priceBrl ?? 0));
    setBillingType(plan.billingType || 'mensal');
    setDurationDays(plan.durationDays ? String(plan.durationDays) : '');
    setFeaturesText((plan.features || []).join('\n'));
    setIsActive(plan.isActive !== false);
    setSortOrder(String(plan.sortOrder ?? 10));
    setFormError(null);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Indique o nome do plano.');
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      const parsedFeatures = featuresText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      const parsedDuration =
        billingType === 'gratis_7d'
          ? Math.max(1, parseInt(durationDays, 10) || 7)
          : durationDays.trim()
          ? Math.max(1, parseInt(durationDays, 10) || 0)
          : null;

      const planPayload: Plan = {
        id: editingPlan ? editingPlan.id : planId.trim(),
        name: name.trim(),
        description: description.trim(),
        price: Number(priceEur) || 0,
        priceEur: Number(priceEur) || 0,
        priceBrl: Number(priceBrl) || 0,
        billingType,
        durationDays: parsedDuration,
        currency: 'EUR',
        maxBusinesses: editingPlan?.maxBusinesses || 1,
        maxReviewsMonth: editingPlan?.maxReviewsMonth || 1000,
        features: parsedFeatures,
        isActive,
        sortOrder: parseInt(sortOrder, 10) || 10
      };

      const saved = await savePlan(planPayload);

      const nextList = editingPlan
        ? plans.map((p) => (p.id === saved.id ? saved : p))
        : [...plans.filter((p) => p.id !== saved.id), saved];
      nextList.sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));

      onPlansUpdated(nextList);
      setShowModal(false);
      onNotify(
        editingPlan
          ? `Plano "${saved.name}" atualizado no Supabase.`
          : `Plano "${saved.name}" criado com sucesso.`,
        'success'
      );
    } catch (err: any) {
      const msg = err?.message || 'Erro ao guardar plano no Supabase.';
      setFormError(msg);
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (plan: Plan) => {
    try {
      const saved = await savePlan({ ...plan, isActive: !plan.isActive });
      onPlansUpdated(plans.map((p) => (p.id === saved.id ? saved : p)));
      onNotify(
        `Plano "${saved.name}" ${saved.isActive ? 'ativado' : 'desativado'}.`,
        'success'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Erro ao atualizar estado do plano.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!planToDelete) return;
    setDeleting(true);
    try {
      await deletePlan(planToDelete.id);
      onPlansUpdated(plans.filter((p) => p.id !== planToDelete.id));
      onNotify(`Plano "${planToDelete.name}" excluído.`, 'success');
      setPlanToDelete(null);
    } catch (err: any) {
      onNotify(err?.message || 'Erro ao excluir plano.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Planos SaaS (Supabase)</h2>
          <p className="text-xs text-slate-500">
            Crie, edite preços (€ / R$), benefícios e o período de teste de 7 dias em tempo real.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition inline-flex items-center justify-center gap-1.5 min-h-[42px] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          <span>Novo Plano</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {plans.map((plan) => (
          <div
            key={plan.id}
            className={`bg-white p-5 rounded-2xl border transition flex flex-col justify-between gap-5 ${
              plan.isActive
                ? 'border-slate-200'
                : 'border-slate-200/70 bg-slate-50/60 opacity-75'
            }`}
          >
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-500">
                    {formatPlanBillingLabel(plan.billingType)}
                    {plan.durationDays ? ` · ${plan.durationDays} dias` : ''}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 truncate mt-0.5">
                    {plan.name}
                  </h3>
                  <div className="text-[10px] font-mono text-slate-400">ID: {plan.id}</div>
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleActive(plan)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer shrink-0 ${
                    plan.isActive
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-slate-500 border border-slate-200'
                  }`}
                >
                  {plan.isActive ? 'Ativo' : 'Inativo'}
                </button>
              </div>

              {plan.description && (
                <p className="text-xs text-slate-600 leading-relaxed">{plan.description}</p>
              )}

              <div className="flex items-baseline gap-4 pt-1 border-t border-slate-100">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                    Europa
                  </span>
                  <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                    {Number(plan.priceEur || 0).toFixed(0)}€
                  </span>
                </div>
                <div className="border-l border-slate-200 pl-4">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                    Brasil
                  </span>
                  <span className="text-lg font-bold text-slate-700 tabular-nums">
                    R$ {Number(plan.priceBrl || 0).toFixed(0)}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                  Benefícios incluídos
                </span>
                {(plan.features || []).length === 0 ? (
                  <p className="text-xs text-slate-400">Sem benefícios listados.</p>
                ) : (
                  (plan.features || []).map((f, idx) => (
                    <div key={idx} className="text-xs text-slate-600 flex items-start gap-1.5">
                      <Check
                        className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5"
                        strokeWidth={2}
                      />
                      <span>{f}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => openEditModal(plan)}
                className="flex-1 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl text-xs transition inline-flex items-center justify-center gap-1.5 min-h-[38px] cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Editar Plano</span>
              </button>
              {plan.id !== 'trial_7d' && (
                <button
                  type="button"
                  onClick={() => setPlanToDelete(plan)}
                  title="Excluir plano"
                  className="p-2 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl transition min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Create / Edit Plan Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingPlan ? `Editar Plano: ${editingPlan.name}` : 'Criar Novo Plano'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" strokeWidth={1.75} />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nome do Plano *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Plano Profissional"
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Identificador (ID)
                  </label>
                  <input
                    type="text"
                    value={planId}
                    disabled={Boolean(editingPlan)}
                    onChange={(e) => setPlanId(e.target.value)}
                    placeholder="Ex: trial_7d ou pro"
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 disabled:text-slate-500 font-mono outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Descrição Curta
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex: Blindagem de avaliações Google + Placas NFC/QR Code."
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:border-slate-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Preço em Euros (€)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={priceEur}
                    onChange={(e) => setPriceEur(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:border-slate-400 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Preço em Reais (R$)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={priceBrl}
                    onChange={(e) => setPriceBrl(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:border-slate-400 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tipo de Cobrança
                  </label>
                  <select
                    value={billingType}
                    onChange={(e) => setBillingType(e.target.value as PlanBillingType)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white outline-none focus:border-slate-400"
                  >
                    <option value="gratis_7d">7 Dias Grátis</option>
                    <option value="unico">Pagamento Único</option>
                    <option value="mensal">Mensal</option>
                    <option value="anual">Anual</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Duração (dias)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    placeholder={billingType === 'gratis_7d' ? '7' : 'Sem limite'}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:border-slate-400 tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Lista de Benefícios (1 por linha)
                </label>
                <textarea
                  rows={4}
                  value={featuresText}
                  onChange={(e) => setFeaturesText(e.target.value)}
                  placeholder="Filtro Inteligente 1-5 Estrelas&#10;Painel CRM & Recuperação"
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:border-slate-400 resize-y"
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span>Plano ativo e visível para os comércios</span>
                </label>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-500">Ordem:</span>
                  <input
                    type="number"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    className="w-14 text-xs p-1.5 rounded-lg border border-slate-200 text-center tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setShowModal(false)}
                  className="py-2.5 px-4 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="py-2.5 px-5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>A guardar...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Guardar Plano</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {planToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Excluir Plano</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Tem a certeza que deseja excluir o plano <strong>{planToDelete.name}</strong>? Esta ação não pode ser desfeita.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPlanToDelete(null)}
                className="py-2 px-4 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="py-2 px-4 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl transition inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>Excluir</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
