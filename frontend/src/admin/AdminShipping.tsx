import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock3,
  Globe2,
  Loader2,
  Lock,
  MapPin,
  MapPinned,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Truck,
} from 'lucide-react';
import { ApiError, api } from '../lib/api';
import type { AppConfig, ShippingZone } from '../types';
import { useLang } from '../i18n';
import { useToast } from '../context/ToastContext';
import { Modal } from '../components/Modal';
import { cn, formatMoney, formatNumber } from '../lib/format';

interface ZoneForm {
  cityEn: string;
  cityAr: string;
  regionEn: string;
  regionAr: string;
  fee: number;
  freeAbove: number;
  etaDays: string;
  isActive: boolean;
  sortOrder: number;
}

function blankForm(nextSort = 1, cityEn = 'Cairo'): ZoneForm {
  return {
    cityEn,
    cityAr: '',
    regionEn: '',
    regionAr: '',
    fee: 5,
    freeAbove: 120,
    etaDays: '2–4 business days',
    isActive: true,
    sortOrder: nextSort,
  };
}

function formFromZone(zone: ShippingZone): ZoneForm {
  return {
    cityEn: zone.cityEn,
    cityAr: zone.cityAr,
    regionEn: zone.regionEn,
    regionAr: zone.regionAr,
    fee: zone.fee,
    freeAbove: zone.freeAbove ?? 0,
    etaDays: zone.etaDays,
    isActive: zone.isActive,
    sortOrder: zone.sortOrder,
  };
}

export default function AdminShipping() {
  const { t, pick, lang } = useLang();
  const toast = useToast();

  const [zones, setZones] = useState<ShippingZone[]>([]);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<ShippingZone | null>(null);
  const [form, setForm] = useState<ZoneForm>(blankForm());
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const demoMode = Boolean(config?.demoMode);

  const load = () => {
    setLoading(true);
    setFailed(false);
    Promise.all([api.get<{ items: ShippingZone[] }>('/admin/shipping-zones'), api.get<AppConfig>('/config')])
      .then(([zoneRes, configRes]) => {
        setZones(zoneRes.items);
        setConfig(configRes);
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const stats = useMemo(() => {
    const active = zones.filter((zone) => zone.isActive).length;
    const avgFee = zones.length ? zones.reduce((sum, zone) => sum + zone.fee, 0) / zones.length : 0;
    const freeZones = zones.filter((zone) => zone.freeAbove !== null).length;
    const served = zones.reduce((sum, zone) => sum + (zone._count?.orders ?? 0), 0);
    return { active, avgFee, freeZones, served };
  }, [zones]);

  const openCreate = () => {
    setEditing(null);
    setForm(blankForm(zones.length + 1));
    setFormError('');
    setEditorOpen(true);
  };

  const openEdit = (zone: ShippingZone) => {
    setEditing(zone);
    setForm(formFromZone(zone));
    setFormError('');
    setEditorOpen(true);
  };

  const closeEditor = () => {
    if (saving) return;
    setEditorOpen(false);
    setEditing(null);
    setFormError('');
  };

  const update = <K extends keyof ZoneForm>(key: K, value: ZoneForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (formError) setFormError('');
  };

  const handleSave = async () => {
    setFormError('');
    if (
      form.cityEn.trim().length < 2 ||
      form.cityAr.trim().length < 2 ||
      form.regionEn.trim().length < 2 ||
      form.regionAr.trim().length < 2 ||
      form.etaDays.trim().length < 2
    ) {
      setFormError(pick('Complete both city and region names in English and Arabic, plus an ETA.', 'أكمل اسم المدينة والمنطقة بالعربية والإنجليزية ومدة التوصيل.'));
      return;
    }
    if (Number(form.fee) < 0) {
      setFormError(pick('Delivery fee cannot be negative.', 'لا يمكن أن تكون رسوم التوصيل سالبة.'));
      return;
    }
    const payload = {
      cityEn: form.cityEn.trim(),
      cityAr: form.cityAr.trim(),
      regionEn: form.regionEn.trim(),
      regionAr: form.regionAr.trim(),
      fee: Number(form.fee) || 0,
      freeAbove: Number(form.freeAbove) > 0 ? Number(form.freeAbove) : null,
      etaDays: form.etaDays.trim(),
      isActive: form.isActive,
      sortOrder: Math.max(0, Math.round(Number(form.sortOrder) || 0)),
    };

    setSaving(true);
    try {
      if (editing) {
        const res = await api.patch<{ zone: ShippingZone }>(`/admin/shipping-zones/${editing.id}`, payload);
        setZones((prev) =>
          prev
            .map((zone) => (zone.id === res.zone.id ? { ...res.zone, _count: editing._count ?? { orders: 0 } } : zone))
            .sort((a, b) => a.sortOrder - b.sortOrder)
        );
      } else {
        const res = await api.post<{ zone: ShippingZone }>('/admin/shipping-zones', payload);
        setZones((prev) => [...prev, { ...res.zone, _count: { orders: 0 } }].sort((a, b) => a.sortOrder - b.sortOrder));
      }
      toast.success(t('shippingSaved'));
      setEditorOpen(false);
      setEditing(null);
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : t('errorGeneric'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (zone: ShippingZone) => {
    setBusyId(zone.id);
    try {
      const res = await api.patch<{ zone: ShippingZone }>(`/admin/shipping-zones/${zone.id}`, { isActive: !zone.isActive });
      setZones((prev) =>
        prev.map((item) => (item.id === zone.id ? { ...res.zone, _count: item._count ?? { orders: 0 } } : item))
      );
      toast.success(t('shippingZoneToggle'));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t('errorGeneric'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (zone: ShippingZone) => {
    if (demoMode) {
      toast.info(t('shippingDeleteLocked'));
      return;
    }
    if (!window.confirm(t('shippingDeleteConfirm', { city: pick(zone.cityEn, zone.cityAr) }))) return;
    setDeletingId(zone.id);
    try {
      await api.delete(`/admin/shipping-zones/${zone.id}`);
      setZones((prev) => prev.filter((item) => item.id !== zone.id));
      toast.success(t('shippingDeleted'));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t('errorGeneric'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="admin-shipping">
      <div className="admin-page-head">
        <div>
          <span className="eyebrow">{t('adminShipping')}</span>
          <h1>{t('shippingTitle')}</h1>
          <p>{t('shippingSubtitle')}</p>
        </div>
        <div className="admin-head-actions">
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={17} /> {t('shippingAdd')}
          </button>
        </div>
      </div>

      <div className="shipping-stat-row">
        <div className="glass-card shipping-stat tone-cobalt">
          <span className="shipping-stat-icon">
            <MapPinned size={19} />
          </span>
          <div>
            <strong className="tabular">{stats.active}</strong>
            <small>{pick('Active delivery zones', 'مناطق توصيل نشطة')}</small>
          </div>
        </div>
        <div className="glass-card shipping-stat tone-emerald">
          <span className="shipping-stat-icon">
            <Truck size={19} />
          </span>
          <div>
            <strong className="tabular">{formatMoney(stats.avgFee)}</strong>
            <small>{pick('Average delivery fee', 'متوسط رسوم التوصيل')}</small>
          </div>
        </div>
        <div className="glass-card shipping-stat tone-amber">
          <span className="shipping-stat-icon">
            <Globe2 size={19} />
          </span>
          <div>
            <strong className="tabular">{stats.freeZones}</strong>
            <small>{pick('Zones with free-shipping threshold', 'مناطق بها شحن مجاني مشروط')}</small>
          </div>
        </div>
        <div className="glass-card shipping-stat tone-violet">
          <span className="shipping-stat-icon">
            <ShieldCheck size={19} />
          </span>
          <div>
            <strong className="tabular">{formatNumber(stats.served)}</strong>
            <small>{pick('Orders attributed to zones', 'طلبات مسجلة على المناطق')}</small>
          </div>
        </div>
      </div>

      <div className="glass-card admin-table-card">
        {failed ? (
          <div className="empty-panel">
            <h3>{t('errorGeneric')}</h3>
            <button type="button" className="btn btn-primary" onClick={load}>
              {t('retry')}
            </button>
          </div>
        ) : loading ? (
          <div className="admin-table-skeleton">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="skeleton-row">
                <span className="skeleton skeleton-line w-20" />
                <span className="skeleton skeleton-line w-30" />
                <span className="skeleton skeleton-line w-20" />
              </div>
            ))}
          </div>
        ) : zones.length === 0 ? (
          <div className="empty-panel">
            <span className="empty-orb">
              <MapPin size={28} />
            </span>
            <h3>{t('shippingEmpty')}</h3>
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              <Plus size={16} /> {t('shippingAdd')}
            </button>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table shipping-table">
              <thead>
                <tr>
                  <th>{t('checkoutCity')}</th>
                  <th>{pick('Region', 'المنطقة')}</th>
                  <th className="num">{t('shippingFee')}</th>
                  <th>{t('shippingFreeAbove')}</th>
                  <th>{t('shippingEta')}</th>
                  <th className="num">{t('adminOrders')}</th>
                  <th>{t('couponsStatus')}</th>
                  <th className="right">{t('colAction')}</th>
                </tr>
              </thead>
              <tbody>
                {zones.map((zone) => (
                  <tr key={zone.id}>
                    <td>
                      <div className="zone-city-cell">
                        <span className="zone-pin">
                          <MapPin size={16} />
                        </span>
                        <div className="table-product">
                          <strong>{pick(zone.cityEn, zone.cityAr)}</strong>
                          <small>{lang === 'en' ? zone.cityAr : zone.cityEn}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="category-text">{pick(zone.regionEn, zone.regionAr)}</span>
                      <small className="cell-sub block">{pick(zone.regionAr, zone.regionEn)}</small>
                    </td>
                    <td className="num tabular">
                      <strong>{formatMoney(zone.fee)}</strong>
                    </td>
                    <td>
                      {zone.freeAbove !== null ? (
                        <span className="free-badge">{t('shippingFreeBadge', { amount: formatMoney(zone.freeAbove, { decimals: false }) })}</span>
                      ) : (
                        <span className="muted-text">{t('shippingNoFreeBadge')}</span>
                      )}
                    </td>
                    <td>
                      <span className="eta-cell">
                        <Clock3 size={14} /> {zone.etaDays}
                      </span>
                    </td>
                    <td className="num tabular">{zone._count?.orders ?? 0}</td>
                    <td>
                      <span className={`status-badge tone-${zone.isActive ? 'emerald' : 'muted'}`}>
                        {zone.isActive ? t('shippingActive') : t('shippingInactive')}
                      </span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className={cn('toggle-switch', zone.isActive && 'is-on')}
                          onClick={() => void handleToggle(zone)}
                          disabled={busyId === zone.id}
                          aria-label={zone.isActive ? t('shippingInactive') : t('shippingActive')}
                          aria-pressed={zone.isActive}
                        >
                          <span />
                        </button>
                        <button type="button" className="icon-btn soft" onClick={() => openEdit(zone)} title={t('shippingEdit')} aria-label={t('shippingEdit')}>
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className={cn('icon-btn soft danger', demoMode && 'is-locked')}
                          onClick={() => void handleDelete(zone)}
                          disabled={demoMode || deletingId === zone.id}
                          title={demoMode ? t('shippingDeleteLocked') : t('delete')}
                          aria-label={t('delete')}
                        >
                          {deletingId === zone.id ? <Loader2 size={15} className="spin" /> : demoMode ? <Lock size={15} /> : <Trash2 size={15} />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={editorOpen}
        title={editing ? t('shippingEdit') : t('shippingAdd')}
        subtitle={pick('Fees drive checkout totals live, so changes apply to new orders immediately.', 'تُحسب الرسوم مباشرة عند الدفع، لذا تُطبق التغييرات على الطلبات الجديدة فورًا.')}
        onClose={closeEditor}
        size="lg"
        footer={
          <>
            <span className="modal-foot-note">{form.cityEn ? `${form.cityEn} · ${formatMoney(form.fee)}` : '—'}</span>
            <div className="modal-foot-actions">
              <button type="button" className="btn btn-ghost" onClick={closeEditor} disabled={saving}>
                {t('cancel')}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void handleSave()} disabled={saving}>
                {saving ? <Loader2 size={16} className="spin" /> : <Check size={16} />}
                {saving ? t('shippingSaving') : t('shippingSave')}
              </button>
            </div>
          </>
        }
      >
        <div className="zone-form">
          {formError && (
            <div className="form-alert error" role="alert">
              {formError}
            </div>
          )}
          <div className="form-grid two">
            <label className="field">
              <span className="field-label">{t('shippingCityEn')}</span>
              <input type="text" value={form.cityEn} onChange={(event) => update('cityEn', event.target.value)} placeholder="Cairo" />
            </label>
            <label className="field">
              <span className="field-label">{t('shippingCityAr')}</span>
              <input dir="rtl" type="text" value={form.cityAr} onChange={(event) => update('cityAr', event.target.value)} placeholder="القاهرة" />
            </label>
            <label className="field">
              <span className="field-label">{t('shippingRegionEn')}</span>
              <input type="text" value={form.regionEn} onChange={(event) => update('regionEn', event.target.value)} placeholder="Cairo & Nile Delta" />
            </label>
            <label className="field">
              <span className="field-label">{t('shippingRegionAr')}</span>
              <input dir="rtl" type="text" value={form.regionAr} onChange={(event) => update('regionAr', event.target.value)} placeholder="القاهرة والدلتا" />
            </label>
          </div>

          <div className="form-grid three">
            <label className="field">
              <span className="field-label">{t('shippingFee')}</span>
              <input type="number" min={0} step="0.01" value={form.fee} onChange={(event) => update('fee', Number(event.target.value))} />
            </label>
            <label className="field">
              <span className="field-label">{t('shippingFreeAbove')}</span>
              <input type="number" min={0} step="0.01" value={form.freeAbove} onChange={(event) => update('freeAbove', Number(event.target.value))} />
              <small className="field-help">{t('shippingNoFree')}</small>
            </label>
            <label className="field">
              <span className="field-label">{t('shippingEta')}</span>
              <input type="text" value={form.etaDays} onChange={(event) => update('etaDays', event.target.value)} placeholder={t('shippingEtaPlaceholder')} />
            </label>
          </div>

          <div className="form-grid two">
            <label className="field">
              <span className="field-label">{t('shippingSort')}</span>
              <input type="number" min={0} value={form.sortOrder} onChange={(event) => update('sortOrder', Number(event.target.value))} />
            </label>
            <div className="field">
              <span className="field-label">{t('shippingActive')}</span>
              <label className="toggle-row panel-toggle">
                <span>{form.isActive ? t('shippingActive') : t('shippingInactive')}</span>
                <input type="checkbox" checked={form.isActive} onChange={(event) => update('isActive', event.target.checked)} />
                <span className="toggle-ui" />
              </label>
            </div>
          </div>

          <div className="zone-preview">
            <span className="zone-preview-icon">
              <Truck size={20} />
            </span>
            <div>
              <strong>
                {form.cityEn || 'City'} · {formatMoney(form.fee)}
              </strong>
              <span>
                {form.freeAbove > 0
                  ? t('shippingFreeBadge', { amount: formatMoney(form.freeAbove, { decimals: false }) })
                  : t('shippingNoFreeBadge')}{' '}
                · {form.etaDays || '—'}
              </span>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
