import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Upload,
  Edit2,
  Trash2,
  Lock,
  Unlock,
  EyeOff,
  Check,
  X,
  Loader2,
  Image as ImageIcon,
  Store,
  Save,
  AlertTriangle
} from 'lucide-react';
import {
  Business,
  CouponTemplate,
  CouponTemplateCategory,
  CouponBannerType,
  CouponAccessType
} from '../../types';
import {
  COUPON_TEMPLATE_CATEGORIES,
  getCouponTemplates,
  saveCouponTemplate,
  deleteCouponTemplate,
  setBusinessTemplateAccess
} from '../../lib/dbService';
import { uploadImageToStorage } from '../../lib/supabase';
import { BusinessLogo } from '../common/BusinessLogo';

interface CouponTemplatesManagerProps {
  businesses: Business[];
  onBusinessUpdated: (biz: Business) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

const BANNER_TYPE_LABELS: Record<CouponBannerType, string> = {
  wide: 'Banner Largo',
  thin: 'Banner Fino',
  vertical: 'Cupão Vertical'
};

const ACCESS_TYPE_LABELS: Record<CouponAccessType, string> = {
  free: 'Gratuito / Incluído',
  paid: 'Premium / Venda',
  private: 'Privado / Rascunho'
};

export const CouponTemplatesManager: React.FC<CouponTemplatesManagerProps> = ({
  businesses,
  onBusinessUpdated,
  onNotify
}) => {
  const [templates, setTemplates] = useState<CouponTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');

  // Create / Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<CouponTemplate | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CouponTemplateCategory>('Geral');
  const [imageUrl, setImageUrl] = useState('');
  const [bannerType, setBannerType] = useState<CouponBannerType>('wide');
  const [accessType, setAccessType] = useState<CouponAccessType>('free');
  const [priceEur, setPriceEur] = useState('15');
  const [isActive, setIsActive] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Unlock for Businesses Modal
  const [unlockModalTemplate, setUnlockModalTemplate] = useState<CouponTemplate | null>(null);
  const [savingUnlockBizId, setSavingUnlockBizId] = useState<string | null>(null);

  // Delete Modal
  const [templateToDelete, setTemplateToDelete] = useState<CouponTemplate | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadTemplates = async () => {
    setLoading(true);
    try {
      const list = await getCouponTemplates();
      setTemplates(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, []);

  const filteredTemplates =
    selectedCategory === 'Todas'
      ? templates
      : templates.filter((t) => t.category === selectedCategory);

  const openCreateModal = () => {
    setEditingTemplate(null);
    setTitle('');
    setCategory('Geral');
    setImageUrl('');
    setBannerType('wide');
    setAccessType('free');
    setPriceEur('15');
    setIsActive(true);
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (tpl: CouponTemplate) => {
    setEditingTemplate(tpl);
    setTitle(tpl.title);
    setCategory(tpl.category);
    setImageUrl(tpl.imageUrl);
    setBannerType(tpl.bannerType);
    setAccessType(tpl.accessType);
    setPriceEur(String(tpl.priceEur || 0));
    setIsActive(tpl.isActive);
    setFormError(null);
    setShowModal(true);
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Selecione um ficheiro de imagem válido (PNG, JPG ou WebP).');
      return;
    }

    setUploading(true);
    setFormError(null);
    try {
      const url = await uploadImageToStorage(file, 'coupon_templates', {
        businessSlug: 'platform',
        maxWidth: 1200,
        quality: 0.82
      });
      if (!url) throw new Error('Não foi possível processar a imagem.');
      setImageUrl(url);
    } catch (err: any) {
      setFormError(err?.message || 'Erro ao carregar imagem.');
    } finally {
      if (e.target) e.target.value = '';
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Indique o título do modelo.');
      return;
    }
    if (!imageUrl.trim()) {
      setFormError('Carregue uma imagem ou indique a URL do modelo.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const saved = await saveCouponTemplate({
        id: editingTemplate?.id,
        createdAt: editingTemplate?.createdAt,
        title: title.trim(),
        category,
        imageUrl: imageUrl.trim(),
        bannerType,
        accessType,
        priceEur: accessType === 'paid' ? Number(priceEur) || 0 : 0,
        isActive
      });

      setTemplates((prev) =>
        editingTemplate
          ? prev.map((t) => (t.id === saved.id ? saved : t))
          : [saved, ...prev]
      );
      setShowModal(false);
      onNotify(
        editingTemplate
          ? `Modelo "${saved.title}" atualizado.`
          : `Modelo "${saved.title}" publicado na biblioteca.`,
        'success'
      );
    } catch (err: any) {
      const msg = err?.message || 'Erro ao guardar modelo no Supabase.';
      setFormError(msg);
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (tpl: CouponTemplate) => {
    try {
      const saved = await saveCouponTemplate({ ...tpl, isActive: !tpl.isActive });
      setTemplates((prev) => prev.map((t) => (t.id === saved.id ? saved : t)));
      onNotify(
        `Modelo "${saved.title}" ${saved.isActive ? 'ativado' : 'desativado'}.`,
        'success'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Erro ao alterar estado do modelo.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!templateToDelete) return;
    setDeleting(true);
    try {
      await deleteCouponTemplate(templateToDelete.id);
      setTemplates((prev) => prev.filter((t) => t.id !== templateToDelete.id));
      onNotify(`Modelo "${templateToDelete.title}" excluído.`, 'success');
      setTemplateToDelete(null);
    } catch (err: any) {
      onNotify(err?.message || 'Erro ao excluir modelo.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleBusinessAccess = async (biz: Business, templateId: string) => {
    const currentlyUnlocked = (biz.unlockedTemplateIds || []).includes(templateId);
    setSavingUnlockBizId(biz.id);
    try {
      const nextIds = await setBusinessTemplateAccess(biz, templateId, !currentlyUnlocked);
      onBusinessUpdated({ ...biz, unlockedTemplateIds: nextIds });
      onNotify(
        !currentlyUnlocked
          ? `Modelo liberado para "${biz.name}".`
          : `Acesso removido de "${biz.name}".`,
        'success'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Erro ao atualizar acesso do estabelecimento.', 'error');
    } finally {
      setSavingUnlockBizId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Biblioteca de Modelos de Cupões</h2>
          <p className="text-xs text-slate-500">
            Disponibilize artes prontas gratuitas ou modelos premium para venda e liberação por estabelecimento.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition inline-flex items-center justify-center gap-1.5 min-h-[42px] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" strokeWidth={1.75} />
          <span>Novo Modelo</span>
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
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 animate-pulse">
              <div className="h-36 bg-slate-100 rounded-xl" />
              <div className="h-4 bg-slate-100 rounded w-2/3" />
              <div className="h-3 bg-slate-100 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : filteredTemplates.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <ImageIcon className="w-6 h-6" strokeWidth={1.75} />
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            Nenhum modelo encontrado nesta categoria
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Adicione o primeiro modelo de cupão de recuperação para disponibilizar na galeria dos comerciantes.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>Adicionar Novo Modelo</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTemplates.map((tpl) => {
            const unlockedCount = businesses.filter((b) =>
              (b.unlockedTemplateIds || []).includes(tpl.id)
            ).length;

            return (
              <div
                key={tpl.id}
                className={`bg-white rounded-2xl border overflow-hidden flex flex-col justify-between transition ${
                  tpl.isActive ? 'border-slate-200' : 'border-slate-200/70 opacity-75'
                }`}
              >
                <div>
                  {/* Preview Container */}
                  <div className="h-44 bg-slate-50 border-b border-slate-100 flex items-center justify-center p-3 overflow-hidden relative">
                    <img
                      src={tpl.imageUrl}
                      alt={tpl.title}
                      referrerPolicy="no-referrer"
                      className="max-h-full max-w-full object-contain rounded-lg shadow-xs"
                    />
                  </div>

                  {/* Metadata */}
                  <div className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 leading-snug">
                        {tpl.title}
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(tpl)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 cursor-pointer ${
                          tpl.isActive
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}
                      >
                        {tpl.isActive ? 'Ativo' : 'Inativo'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span>{tpl.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{BANNER_TYPE_LABELS[tpl.bannerType]}</span>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs font-semibold pt-1">
                      {tpl.accessType === 'free' && (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <Unlock className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>Gratuito / Incluído</span>
                        </span>
                      )}
                      {tpl.accessType === 'paid' && (
                        <span className="inline-flex items-center gap-1 text-amber-700 tabular-nums">
                          <Lock className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>
                            Premium · {Number(tpl.priceEur || 0).toFixed(0)}€
                            {unlockedCount > 0 ? ` (${unlockedCount} ${unlockedCount === 1 ? 'loja' : 'lojas'})` : ''}
                          </span>
                        </span>
                      )}
                      {tpl.accessType === 'private' && (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <EyeOff className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>Privado / Rascunho</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-2">
                  {tpl.accessType === 'paid' && (
                    <button
                      type="button"
                      onClick={() => setUnlockModalTemplate(tpl)}
                      className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition inline-flex items-center justify-center gap-1.5 min-h-[38px] cursor-pointer"
                    >
                      <Store className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Liberar para Comércios</span>
                    </button>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(tpl)}
                      className="flex-1 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl transition inline-flex items-center justify-center gap-1.5 min-h-[36px] cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTemplateToDelete(tpl)}
                      title="Excluir modelo"
                      className="p-2 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl transition min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Template Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingTemplate ? 'Editar Modelo de Cupão' : 'Novo Modelo de Cupão'}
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

            <form onSubmit={handleSave} className="space-y-4">
              {/* Image Upload & Preview */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Imagem do Cupão / Banner *
                </label>
                {imageUrl && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-center max-h-48 overflow-hidden">
                    <img
                      src={imageUrl}
                      alt="Pré-visualização"
                      referrerPolicy="no-referrer"
                      className="max-h-40 max-w-full object-contain rounded-lg"
                    />
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-xl transition inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>A enviar...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" strokeWidth={1.75} />
                        <span>Carregar Imagem</span>
                      </>
                    )}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadImage}
                    className="hidden"
                  />
                  <input
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="Ou cole a URL da imagem https://..."
                    className="flex-1 text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:border-slate-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Título do Modelo *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Barbearia Premium Gold ou Higienização 15% OFF"
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:border-slate-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Categoria / Nicho
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as CouponTemplateCategory)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white outline-none focus:border-slate-400"
                  >
                    {COUPON_TEMPLATE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Formato do Banner
                  </label>
                  <select
                    value={bannerType}
                    onChange={(e) => setBannerType(e.target.value as CouponBannerType)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white outline-none focus:border-slate-400"
                  >
                    <option value="wide">Banner Largo (wide)</option>
                    <option value="thin">Banner Fino (thin)</option>
                    <option value="vertical">Cupão Vertical (vertical)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tipo de Acesso
                  </label>
                  <select
                    value={accessType}
                    onChange={(e) => setAccessType(e.target.value as CouponAccessType)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white outline-none focus:border-slate-400"
                  >
                    <option value="free">{ACCESS_TYPE_LABELS.free}</option>
                    <option value="paid">{ACCESS_TYPE_LABELS.paid}</option>
                    <option value="private">{ACCESS_TYPE_LABELS.private}</option>
                  </select>
                </div>

                {accessType === 'paid' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Preço (€)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={priceEur}
                      onChange={(e) => setPriceEur(e.target.value)}
                      placeholder="15"
                      className="w-full text-xs p-2.5 rounded-xl border border-slate-200 outline-none focus:border-slate-400 tabular-nums"
                    />
                  </div>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <span>Modelo ativo</span>
              </label>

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
                  disabled={saving || uploading}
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
                      <span>Guardar Modelo</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Unlock Template for Specific Businesses Modal */}
      {unlockModalTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Liberar para Comércios</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {unlockModalTemplate.title} · {Number(unlockModalTemplate.priceEur || 0).toFixed(0)}€
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUnlockModalTemplate(null)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
              {businesses.map((biz) => {
                const isUnlocked = (biz.unlockedTemplateIds || []).includes(unlockModalTemplate.id);
                const isSavingThis = savingUnlockBizId === biz.id;

                return (
                  <label
                    key={biz.id}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition cursor-pointer ${
                      isUnlocked
                        ? 'bg-emerald-50/60 border-emerald-200'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BusinessLogo
                        url={biz.logoUrl}
                        name={biz.name}
                        size="xs"
                        rounded="rounded-lg"
                        className="shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{biz.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono truncate">
                          ?b={biz.slug}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isSavingThis ? (
                        <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
                      ) : (
                        <input
                          type="checkbox"
                          checked={isUnlocked}
                          onChange={() =>
                            handleToggleBusinessAccess(biz, unlockModalTemplate.id)
                          }
                          className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 cursor-pointer"
                        />
                      )}
                    </div>
                  </label>
                );
              })}

              {businesses.length === 0 && (
                <p className="text-xs text-slate-500 text-center py-6">
                  Nenhum estabelecimento cadastrado.
                </p>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setUnlockModalTemplate(null)}
                className="py-2 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Concluir</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {templateToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Excluir Modelo</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Tem a certeza que deseja excluir o modelo <strong>{templateToDelete.title}</strong>? Esta ação não pode ser desfeita.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setTemplateToDelete(null)}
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
