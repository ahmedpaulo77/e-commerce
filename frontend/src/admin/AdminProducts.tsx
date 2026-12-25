import { useEffect, useMemo, useState } from 'react';
import {
  Image as ImageIcon,
  Loader2,
  Lock,
  Package,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { ApiError, api } from '../lib/api';
import type { AppConfig, Category, Product, ProductPayload, Spec } from '../types';
import { useLang } from '../i18n';
import { useToast } from '../context/ToastContext';
import { Modal } from '../components/Modal';
import { SmartImage } from '../components/SmartImage';
import { cn, formatMoney } from '../lib/format';

interface VariantForm {
  key: string;
  id?: string;
  sku: string;
  labelEn: string;
  labelAr: string;
  colorNameEn: string;
  colorNameAr: string;
  colorHex: string;
  capacity: string;
  wattage: string;
  price: number;
  compareAtPrice: number;
  stock: number;
  lowStockThreshold: number;
  reorderQty: number;
  daysOfSupply: number;
}

interface ProductForm {
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  brand: string;
  categoryId: string;
  warrantyMonths: number;
  isFeatured: boolean;
  isBestSeller: boolean;
  rating: number;
  reviewCount: number;
  imageUrl: string;
  galleryText: string;
  specs: Spec[];
  variants: VariantForm[];
}

type EditorTab = 'basics' | 'details' | 'variants';

let keyCounter = 0;
const nextKey = () => {
  keyCounter += 1;
  return `variant-${Date.now()}-${keyCounter}`;
};

function blankVariant(): VariantForm {
  return {
    key: nextKey(),
    sku: '',
    labelEn: '',
    labelAr: '',
    colorNameEn: '',
    colorNameAr: '',
    colorHex: '#2563EB',
    capacity: '',
    wattage: '',
    price: 0,
    compareAtPrice: 0,
    stock: 0,
    lowStockThreshold: 10,
    reorderQty: 50,
    daysOfSupply: 30,
  };
}

function blankSpec(): Spec {
  return { labelEn: '', labelAr: '', valueEn: '', valueAr: '' };
}

function blankForm(categories: Category[]): ProductForm {
  return {
    nameEn: '',
    nameAr: '',
    descriptionEn: '',
    descriptionAr: '',
    brand: '',
    categoryId: categories[0]?.id ?? '',
    warrantyMonths: 12,
    isFeatured: false,
    isBestSeller: false,
    rating: 4.7,
    reviewCount: 0,
    imageUrl: '',
    galleryText: '',
    specs: [],
    variants: [blankVariant()],
  };
}

function formFromProduct(product: Product): ProductForm {
  return {
    nameEn: product.nameEn,
    nameAr: product.nameAr,
    descriptionEn: product.descriptionEn,
    descriptionAr: product.descriptionAr,
    brand: product.brand,
    categoryId: product.categoryId,
    warrantyMonths: product.warrantyMonths,
    isFeatured: product.isFeatured,
    isBestSeller: product.isBestSeller,
    rating: product.rating,
    reviewCount: product.reviewCount,
    imageUrl: product.imageUrl,
    galleryText: (product.gallery ?? []).filter((url) => url !== product.imageUrl).join('\n'),
    specs: product.specs ?? [],
    variants: product.variants.map((variant) => ({
      key: variant.id,
      id: variant.id,
      sku: variant.sku,
      labelEn: variant.labelEn,
      labelAr: variant.labelAr,
      colorNameEn: variant.colorNameEn,
      colorNameAr: variant.colorNameAr,
      colorHex: variant.colorHex,
      capacity: variant.capacity ?? '',
      wattage: variant.wattage ?? '',
      price: variant.price,
      compareAtPrice: variant.compareAtPrice ?? 0,
      stock: variant.stock,
      lowStockThreshold: variant.lowStockThreshold,
      reorderQty: variant.reorderQty,
      daysOfSupply: variant.daysOfSupply,
    })),
  };
}

export default function AdminProducts() {
  const { t, pick } = useLang();
  const toast = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductForm | null>(null);
  const [tab, setTab] = useState<EditorTab>('basics');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const demoMode = Boolean(config?.demoMode);

  const load = () => {
    setLoading(true);
    setFailed(false);
    Promise.all([
      api.get<{ items: Product[] }>('/admin/products'),
      api.get<{ items: Category[] }>('/categories'),
      api.get<AppConfig>('/config'),
    ])
      .then(([productRes, categoryRes, configRes]) => {
        setProducts(productRes.items);
        setCategories(categoryRes.items);
        setConfig(configRes);
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (product) =>
        product.nameEn.toLowerCase().includes(q) ||
        product.nameAr.includes(q) ||
        product.brand.toLowerCase().includes(q) ||
        product.variants.some((variant) => variant.sku.toLowerCase().includes(q))
    );
  }, [products, search]);

  const openCreate = () => {
    setEditing(null);
    setForm(blankForm(categories));
    setTab('basics');
    setFormError('');
    setEditorOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    setForm(formFromProduct(product));
    setTab('basics');
    setFormError('');
    setEditorOpen(true);
  };

  const closeEditor = () => {
    if (saving) return;
    setEditorOpen(false);
    setEditing(null);
    setForm(null);
    setFormError('');
  };

  const updateForm = <K extends keyof ProductForm>(key: K, value: ProductForm[K]) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
    if (formError) setFormError('');
  };

  const updateVariant = (key: string, patch: Partial<VariantForm>) => {
    setForm((prev) =>
      prev
        ? { ...prev, variants: prev.variants.map((variant) => (variant.key === key ? { ...variant, ...patch } : variant)) }
        : prev
    );
    if (formError) setFormError('');
  };

  const addVariant = () => {
    setForm((prev) => (prev ? { ...prev, variants: [...prev.variants, blankVariant()] } : prev));
  };

  const removeVariant = (variant: VariantForm) => {
    if (variant.id) {
      toast.info(t('productVariantLocked'));
      return;
    }
    setForm((prev) => (prev ? { ...prev, variants: prev.variants.filter((item) => item.key !== variant.key) } : prev));
  };

  const updateSpec = (index: number, patch: Partial<Spec>) => {
    setForm((prev) =>
      prev ? { ...prev, specs: prev.specs.map((spec, i) => (i === index ? { ...spec, ...patch } : spec)) } : prev
    );
  };

  const buildPayload = (data: ProductForm): ProductPayload => ({
    nameEn: data.nameEn.trim(),
    nameAr: data.nameAr.trim(),
    descriptionEn: data.descriptionEn.trim(),
    descriptionAr: data.descriptionAr.trim(),
    brand: data.brand.trim(),
    categoryId: data.categoryId,
    warrantyMonths: Number(data.warrantyMonths) || 0,
    isFeatured: data.isFeatured,
    isBestSeller: data.isBestSeller,
    rating: Math.min(5, Math.max(0, Number(data.rating) || 0)),
    reviewCount: Math.max(0, Math.round(Number(data.reviewCount) || 0)),
    imageUrl: data.imageUrl.trim(),
    gallery: data.galleryText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean),
    specs: data.specs.filter(
      (spec) => spec.labelEn.trim() && spec.labelAr.trim() && spec.valueEn.trim() && spec.valueAr.trim()
    ),
    variants: data.variants.map((variant) => ({
      ...(variant.id ? { id: variant.id } : {}),
      sku: variant.sku.trim() || undefined,
      labelEn: variant.labelEn.trim(),
      labelAr: variant.labelAr.trim(),
      colorNameEn: variant.colorNameEn.trim(),
      colorNameAr: variant.colorNameAr.trim(),
      colorHex: variant.colorHex,
      capacity: variant.capacity.trim() || null,
      wattage: variant.wattage.trim() || null,
      price: Number(variant.price) || 0,
      compareAtPrice: Number(variant.compareAtPrice) > 0 ? Number(variant.compareAtPrice) : null,
      stock: Math.max(0, Math.round(Number(variant.stock) || 0)),
      lowStockThreshold: Math.max(0, Math.round(Number(variant.lowStockThreshold) || 0)),
      reorderQty: Math.max(1, Math.round(Number(variant.reorderQty) || 1)),
      daysOfSupply: Math.max(0, Math.round(Number(variant.daysOfSupply) || 0)),
    })),
  });

  const handleSave = async () => {
    if (!form) return;
    setFormError('');

    const basicsValid =
      form.nameEn.trim().length >= 2 &&
      form.nameAr.trim().length >= 2 &&
      form.descriptionEn.trim().length >= 10 &&
      form.descriptionAr.trim().length >= 10 &&
      form.brand.trim().length >= 1 &&
      form.categoryId.length >= 1 &&
      /^https?:\/\//.test(form.imageUrl.trim());
    if (!basicsValid) {
      setTab('basics');
      setFormError(t('productFormRequired'));
      return;
    }

    const variantsValid =
      form.variants.length > 0 &&
      form.variants.every(
        (variant) =>
          variant.labelEn.trim() &&
          variant.labelAr.trim() &&
          variant.colorNameEn.trim() &&
          variant.colorNameAr.trim() &&
          /^#[0-9a-fA-F]{6}$/.test(variant.colorHex) &&
          Number(variant.price) >= 0
      );
    if (!variantsValid) {
      setTab('variants');
      setFormError(t('productVariantRequired'));
      return;
    }

    setSaving(true);
    try {
      const payload = buildPayload(form);
      if (editing) {
        const res = await api.put<{ product: Product }>(`/admin/products/${editing.id}`, payload);
        toast.success(t('productUpdated'));
        setProducts((prev) => prev.map((item) => (item.id === res.product.id ? res.product : item)));
      } else {
        const res = await api.post<{ product: Product }>('/admin/products', payload);
        toast.success(t('productCreated'));
        setProducts((prev) => [res.product, ...prev]);
      }
      setEditorOpen(false);
      setEditing(null);
      setForm(null);
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : t('errorGeneric'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (product: Product) => {
    if (demoMode) {
      toast.info(t('productDeleteLocked'));
      return;
    }
    if (!window.confirm(t('productDeleteConfirm', { name: product.nameEn }))) return;
    setDeletingId(product.id);
    try {
      await api.delete(`/admin/products/${product.id}`);
      setProducts((prev) => prev.filter((item) => item.id !== product.id));
      toast.success(t('productDeleted'));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t('errorGeneric'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="admin-products">
      <div className="admin-page-head">
        <div>
          <span className="eyebrow">{t('adminProducts')}</span>
          <h1>{t('productsTitle')}</h1>
          <p>{t('productsSubtitle')}</p>
        </div>
        <div className="admin-head-actions">
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={17} /> {t('productsAdd')}
          </button>
        </div>
      </div>

      {demoMode && (
        <div className="demo-banner">
          <span className="demo-banner-icon">
            <ShieldAlert size={18} />
          </span>
          <div>
            <strong>{t('demoMode')}</strong>
            <span>{t('demoModeDesc')}</span>
          </div>
        </div>
      )}

      <div className="glass-card admin-table-card">
        <div className="admin-table-toolbar">
          <label className="search-field">
            <Search size={17} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('productsSearch')}
              aria-label={t('productsSearch')}
            />
            {search && (
              <button type="button" onClick={() => setSearch('')} aria-label={t('shopClearFilters')}>
                <X size={15} />
              </button>
            )}
          </label>
          <span className="toolbar-count">{t('productsCount', { count: filtered.length })}</span>
        </div>

        {failed ? (
          <div className="empty-panel">
            <h3>{t('errorGeneric')}</h3>
            <button type="button" className="btn btn-primary" onClick={load}>
              {t('retry')}
            </button>
          </div>
        ) : loading ? (
          <div className="admin-table-skeleton">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="skeleton-row">
                <span className="skeleton skeleton-avatar" />
                <span className="skeleton skeleton-line w-30" />
                <span className="skeleton skeleton-line w-20" />
                <span className="skeleton skeleton-line w-15" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-panel">
            <span className="empty-orb">
              <Package size={28} />
            </span>
            <h3>{t('productsEmpty')}</h3>
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              <Plus size={16} /> {t('productsAdd')}
            </button>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table products-table">
              <thead>
                <tr>
                  <th>{t('colProduct')}</th>
                  <th>{t('shopCategory')}</th>
                  <th className="num">{t('productsColVariants')}</th>
                  <th>{t('productsColPrice')}</th>
                  <th className="num">{t('productsColStock')}</th>
                  <th>{t('productsColStatus')}</th>
                  <th className="right">{t('colAction')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((product) => {
                  const lowCount = product.variants.filter(
                    (variant) => variant.stock > 0 && variant.stock <= variant.lowStockThreshold
                  ).length;
                  const outCount = product.variants.filter((variant) => variant.stock <= 0).length;
                  const status = outCount > 0 && product.totalStock === 0
                    ? { label: t('productsOut'), className: 'tone-coral' }
                    : lowCount > 0 || outCount > 0
                      ? { label: t('productsLow'), className: 'tone-amber' }
                      : { label: t('productsHealthy'), className: 'tone-emerald' };
                  return (
                    <tr key={product.id}>
                      <td>
                        <div className="product-table-cell">
                          <span className="product-table-thumb">
                            <SmartImage src={product.imageUrl} alt={pick(product.nameEn, product.nameAr)} />
                          </span>
                          <div className="table-product">
                            <strong>{pick(product.nameEn, product.nameAr)}</strong>
                            <small>
                              {product.brand} · {product.variants[0]?.sku ?? '—'}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="category-text">{pick(product.category.nameEn, product.category.nameAr)}</span>
                      </td>
                      <td className="num tabular">{product.variantCount}</td>
                      <td className="tabular price-cell">
                        {formatMoney(product.priceMin, { decimals: false })}
                        {product.priceMin !== product.priceMax && ` – ${formatMoney(product.priceMax, { decimals: false })}`}
                      </td>
                      <td className="num tabular">
                        <strong>{product.totalStock}</strong>
                        {outCount > 0 && <small className="stock-sub coral">{outCount} {t('statusOut').toLowerCase()}</small>}
                        {outCount === 0 && lowCount > 0 && <small className="stock-sub amber">{lowCount} {t('productsLow').toLowerCase()}</small>}
                      </td>
                      <td>
                        <span className={`priority-pill ${status.className}`}>{status.label}</span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button type="button" className="icon-btn soft" onClick={() => openEdit(product)} title={t('productsEdit')} aria-label={t('productsEdit')}>
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            className={cn('icon-btn soft danger', demoMode && 'is-locked')}
                            onClick={() => void handleDelete(product)}
                            disabled={demoMode || deletingId === product.id}
                            title={demoMode ? t('productDeleteLocked') : t('productsDelete')}
                            aria-label={t('productsDelete')}
                          >
                            {deletingId === product.id ? <Loader2 size={15} className="spin" /> : demoMode ? <Lock size={15} /> : <Trash2 size={15} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={editorOpen && form !== null}
        title={editing ? t('productModalEdit') : t('productModalNew')}
        subtitle={t('productModalSubtitle')}
        onClose={closeEditor}
        size="xl"
        footer={
          <>
            <span className="modal-foot-note">
              {editing ? `${editing.nameEn} · ${editing.slug}` : t('productSlugNote')}
            </span>
            <div className="modal-foot-actions">
              <button type="button" className="btn btn-ghost" onClick={closeEditor} disabled={saving}>
                {t('cancel')}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void handleSave()} disabled={saving}>
                {saving ? <Loader2 size={16} className="spin" /> : null}
                {saving ? t('productSaving') : t('productSave')}
              </button>
            </div>
          </>
        }
      >
        {form && (
          <div className="product-editor">
            <div className="editor-tabs">
              <button type="button" className={cn(tab === 'basics' && 'is-active')} onClick={() => setTab('basics')}>
                {t('productBasics')}
              </button>
              <button type="button" className={cn(tab === 'details' && 'is-active')} onClick={() => setTab('details')}>
                {t('productDetailsTab')} <span>{form.specs.length}</span>
              </button>
              <button type="button" className={cn(tab === 'variants' && 'is-active')} onClick={() => setTab('variants')}>
                {t('productVariantsTab')} <span>{form.variants.length}</span>
              </button>
            </div>

            {formError && (
              <div className="form-alert error" role="alert">
                {formError}
              </div>
            )}

            {tab === 'basics' && (
              <div className="editor-pane">
                <div className="form-grid two">
                  <label className="field">
                    <span className="field-label">{t('productNameEn')}</span>
                    <input type="text" value={form.nameEn} onChange={(event) => updateForm('nameEn', event.target.value)} />
                  </label>
                  <label className="field">
                    <span className="field-label">{t('productNameAr')}</span>
                    <input dir="rtl" type="text" value={form.nameAr} onChange={(event) => updateForm('nameAr', event.target.value)} />
                  </label>
                  <label className="field">
                    <span className="field-label">{t('productDescriptionEn')}</span>
                    <textarea rows={4} value={form.descriptionEn} onChange={(event) => updateForm('descriptionEn', event.target.value)} />
                  </label>
                  <label className="field">
                    <span className="field-label">{t('productDescriptionAr')}</span>
                    <textarea dir="rtl" rows={4} value={form.descriptionAr} onChange={(event) => updateForm('descriptionAr', event.target.value)} />
                  </label>
                </div>

                <div className="form-grid four">
                  <label className="field">
                    <span className="field-label">{t('productBrand')}</span>
                    <input type="text" value={form.brand} onChange={(event) => updateForm('brand', event.target.value)} />
                  </label>
                  <label className="field">
                    <span className="field-label">{t('productCategory')}</span>
                    <select value={form.categoryId} onChange={(event) => updateForm('categoryId', event.target.value)}>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {pick(category.nameEn, category.nameAr)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span className="field-label">{t('productWarrantyMonths')}</span>
                    <input type="number" min={0} max={120} value={form.warrantyMonths} onChange={(event) => updateForm('warrantyMonths', Number(event.target.value))} />
                  </label>
                  <div className="field-checkbox-stack">
                    <label className="check-row">
                      <input type="checkbox" checked={form.isFeatured} onChange={(event) => updateForm('isFeatured', event.target.checked)} />
                      <span className="check-ui" />
                      <span>{t('productFeatured')}</span>
                    </label>
                    <label className="check-row">
                      <input type="checkbox" checked={form.isBestSeller} onChange={(event) => updateForm('isBestSeller', event.target.checked)} />
                      <span className="check-ui" />
                      <span>{t('productBestSeller')}</span>
                    </label>
                  </div>
                </div>

                <div className="form-grid four">
                  <label className="field">
                    <span className="field-label">{t('productRating')}</span>
                    <input type="number" min={0} max={5} step={0.1} value={form.rating} onChange={(event) => updateForm('rating', Number(event.target.value))} />
                  </label>
                  <label className="field">
                    <span className="field-label">{t('productReviewCount')}</span>
                    <input type="number" min={0} value={form.reviewCount} onChange={(event) => updateForm('reviewCount', Number(event.target.value))} />
                  </label>
                  <label className="field span-2">
                    <span className="field-label">{t('productMainImage')}</span>
                    <input type="url" value={form.imageUrl} onChange={(event) => updateForm('imageUrl', event.target.value)} placeholder="https://…" />
                  </label>
                </div>

                <div className="editor-image-row">
                  <div className="editor-image-preview">
                    {form.imageUrl ? (
                      <SmartImage src={form.imageUrl} alt={form.nameEn || 'Preview'} />
                    ) : (
                      <span className="image-placeholder">
                        <ImageIcon size={24} />
                        {t('productImagesLabel')}
                      </span>
                    )}
                  </div>
                  <label className="field grow">
                    <span className="field-label">{t('productGallery')}</span>
                    <textarea rows={5} value={form.galleryText} onChange={(event) => updateForm('galleryText', event.target.value)} placeholder={'https://…\nhttps://…'} />
                  </label>
                </div>
              </div>
            )}

            {tab === 'details' && (
              <div className="editor-pane">
                <div className="spec-editor-head">
                  <div>
                    <h3>{t('productSpecs')}</h3>
                    <p>{pick('Rows with empty cells are skipped when saving.', 'تُتجاهل الصفوف ذات الخلايا الفارغة عند الحفظ.')}</p>
                  </div>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => updateForm('specs', [...form.specs, blankSpec()])}>
                    <Plus size={15} /> {t('productSpecAdd')}
                  </button>
                </div>
                {form.specs.length === 0 ? (
                  <div className="editor-empty">
                    <span>{t('productSpecsEmpty')}</span>
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => updateForm('specs', [blankSpec()])}>
                      <Plus size={15} /> {t('productSpecAdd')}
                    </button>
                  </div>
                ) : (
                  <div className="spec-editor-list">
                    {form.specs.map((spec, index) => (
                      <div key={index} className="spec-editor-row">
                        <span className="spec-row-num">{index + 1}</span>
                        <div className="form-grid two">
                          <label className="field">
                            <span className="field-label">{t('productSpecLabelEn')}</span>
                            <input type="text" value={spec.labelEn} onChange={(event) => updateSpec(index, { labelEn: event.target.value })} />
                          </label>
                          <label className="field">
                            <span className="field-label">{t('productSpecLabelAr')}</span>
                            <input dir="rtl" type="text" value={spec.labelAr} onChange={(event) => updateSpec(index, { labelAr: event.target.value })} />
                          </label>
                          <label className="field">
                            <span className="field-label">{t('productSpecValueEn')}</span>
                            <input type="text" value={spec.valueEn} onChange={(event) => updateSpec(index, { valueEn: event.target.value })} />
                          </label>
                          <label className="field">
                            <span className="field-label">{t('productSpecValueAr')}</span>
                            <input dir="rtl" type="text" value={spec.valueAr} onChange={(event) => updateSpec(index, { valueAr: event.target.value })} />
                          </label>
                        </div>
                        <button type="button" className="icon-btn soft danger spec-remove" onClick={() => updateForm('specs', form.specs.filter((_, i) => i !== index))} aria-label={t('delete')}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'variants' && (
              <div className="editor-pane">
                <div className="spec-editor-head">
                  <div>
                    <h3>{t('productVariants')}</h3>
                    <p>{pick('Each variant has its own live SKU, price and stock count.', 'كل خيار له رمز SKU وسعر ومخزون مستقل.')}</p>
                  </div>
                  <button type="button" className="btn btn-soft btn-sm" onClick={addVariant}>
                    <Plus size={15} /> {t('productVariantAdd')}
                  </button>
                </div>

                {demoMode && form.variants.some((variant) => variant.id) && (
                  <p className="variant-lock-note">
                    <Lock size={14} /> {t('productVariantLocked')}
                  </p>
                )}

                <div className="variant-editor-list">
                  {form.variants.map((variant, index) => (
                    <section key={variant.key} className="variant-editor-card">
                      <header className="variant-editor-head">
                        <div>
                          <span className="variant-index">{String(index + 1).padStart(2, '0')}</span>
                          <strong>{variant.labelEn || t('productVariantNew')}</strong>
                          {variant.id ? <span className="existing-chip">{variant.sku}</span> : <span className="new-chip">New</span>}
                        </div>
                        <button
                          type="button"
                          className={cn('icon-btn soft danger', variant.id && 'is-locked')}
                          onClick={() => removeVariant(variant)}
                          disabled={Boolean(variant.id)}
                          title={variant.id ? t('productVariantLocked') : t('productVariantRemove')}
                          aria-label={t('productVariantRemove')}
                        >
                          {variant.id ? <Lock size={15} /> : <Trash2 size={15} />}
                        </button>
                      </header>

                      <div className="form-grid three">
                        <label className="field">
                          <span className="field-label">{t('productVariantLabelEn')}</span>
                          <input type="text" value={variant.labelEn} onChange={(event) => updateVariant(variant.key, { labelEn: event.target.value })} placeholder="Midnight Black" />
                        </label>
                        <label className="field">
                          <span className="field-label">{t('productVariantLabelAr')}</span>
                          <input dir="rtl" type="text" value={variant.labelAr} onChange={(event) => updateVariant(variant.key, { labelAr: event.target.value })} placeholder="أسود منتصف الليل" />
                        </label>
                        <label className="field">
                          <span className="field-label">{t('productSkuAuto')}</span>
                          <input type="text" value={variant.sku} onChange={(event) => updateVariant(variant.key, { sku: event.target.value.toUpperCase() })} placeholder="HD-XXX-BLK" />
                        </label>
                      </div>

                      <div className="form-grid four">
                        <label className="field">
                          <span className="field-label">{t('productColorEn')}</span>
                          <input type="text" value={variant.colorNameEn} onChange={(event) => updateVariant(variant.key, { colorNameEn: event.target.value })} />
                        </label>
                        <label className="field">
                          <span className="field-label">{t('productColorAr')}</span>
                          <input dir="rtl" type="text" value={variant.colorNameAr} onChange={(event) => updateVariant(variant.key, { colorNameAr: event.target.value })} />
                        </label>
                        <label className="field">
                          <span className="field-label">{t('productColorHex')}</span>
                          <div className="color-input-wrap">
                            <input type="color" value={variant.colorHex} onChange={(event) => updateVariant(variant.key, { colorHex: event.target.value.toUpperCase() })} aria-label={t('productColorHex')} />
                            <input type="text" value={variant.colorHex} onChange={(event) => updateVariant(variant.key, { colorHex: event.target.value })} />
                          </div>
                        </label>
                        <div className="field">
                          <span className="field-label">{pick('Preview', 'معاينة')}</span>
                          <span className="variant-preview">
                            <i className="color-swatch" style={{ background: variant.colorHex }} />
                            {variant.colorNameEn || '—'}
                          </span>
                        </div>
                      </div>

                      <div className="form-grid four">
                        <label className="field">
                          <span className="field-label">{t('productCapacity')}</span>
                          <input type="text" value={variant.capacity} onChange={(event) => updateVariant(variant.key, { capacity: event.target.value })} placeholder="e.g. 20,000 mAh" />
                        </label>
                        <label className="field">
                          <span className="field-label">{t('productWattage')}</span>
                          <input type="text" value={variant.wattage} onChange={(event) => updateVariant(variant.key, { wattage: event.target.value })} placeholder="e.g. 65W" />
                        </label>
                        <label className="field">
                          <span className="field-label">{t('productPrice')}</span>
                          <input type="number" min={0} step="0.01" value={variant.price} onChange={(event) => updateVariant(variant.key, { price: Number(event.target.value) })} />
                        </label>
                        <label className="field">
                          <span className="field-label">{t('productCompareAt')}</span>
                          <input type="number" min={0} step="0.01" value={variant.compareAtPrice} onChange={(event) => updateVariant(variant.key, { compareAtPrice: Number(event.target.value) })} />
                        </label>
                      </div>

                      <div className="form-grid four">
                        <label className="field">
                          <span className="field-label">{t('productStock')}</span>
                          <input type="number" min={0} value={variant.stock} onChange={(event) => updateVariant(variant.key, { stock: Number(event.target.value) })} />
                        </label>
                        <label className="field">
                          <span className="field-label">{t('productLowThreshold')}</span>
                          <input type="number" min={0} value={variant.lowStockThreshold} onChange={(event) => updateVariant(variant.key, { lowStockThreshold: Number(event.target.value) })} />
                        </label>
                        <label className="field">
                          <span className="field-label">{t('productReorderQty')}</span>
                          <input type="number" min={1} value={variant.reorderQty} onChange={(event) => updateVariant(variant.key, { reorderQty: Number(event.target.value) })} />
                        </label>
                        <label className="field">
                          <span className="field-label">{t('productDaysSupply')}</span>
                          <input type="number" min={0} value={variant.daysOfSupply} onChange={(event) => updateVariant(variant.key, { daysOfSupply: Number(event.target.value) })} />
                        </label>
                      </div>
                    </section>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
