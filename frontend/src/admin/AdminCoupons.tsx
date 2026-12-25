import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  Clock3,
  Loader2,
  Lock,
  Pencil,
  Plus,
  TicketPercent,
  Trash2,
} from 'lucide-react';
import { ApiError, api } from '../lib/api';
import type { AppConfig, Coupon } from '../types';
import { useLang } from '../i18n';
import { useToast } from '../context/ToastContext';
import { Modal } from '../components/Modal';
import { cn, formatDate, formatMoney, formatNumber } from '../lib/format';

interface CouponForm {
  code: string;
  descriptionEn: string;
  descriptionAr: string;
  type: 'PERCENT' | 'FIXED';
  value: number;
  minOrderAmount: number;
  maxDiscount: number;
  usageLimit: number;
  isActive: boolean;
  expiresAt: string;
}

function defaultExpiry(days = 30): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function blankForm(): CouponForm {
  return {
    code: '',
    descriptionEn: '',
    descriptionAr: '',
    type: 'PERCENT',
    value: 10,
    minOrderAmount: 50,
    maxDiscount: 25,
    usageLimit: 100,
    isActive: true,
    expiresAt: defaultExpiry(30),
  };
}

function formFromCoupon(coupon: Coupon): CouponForm {
  return {
    code: coupon.code,
    descriptionEn: coupon.descriptionEn,
    descriptionAr: coupon.descriptionAr,
    type: coupon.type,
    value: coupon.value,
    minOrderAmount: coupon.minOrderAmount,
    maxDiscount: coupon.maxDiscount ?? 0,
    usageLimit: coupon.usageLimit ?? 0,
    isActive: coupon.isActive,
    expiresAt: coupon.expiresAt.slice(0, 10),
  };
}

export default function AdminCoupons() {
  const { t, pick, lang } = useLang();
  const toast = useToast();

  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [form, setForm] = useState<CouponForm>(blankForm());
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const demoMode = Boolean(config?.demoMode);

  const load = () => {
    setLoading(true);
    setFailed(false);
    Promise.all([api.get<{ items: Coupon[] }>('/admin/coupons'), api.get<AppConfig>('/config')])
      .then(([couponRes, configRes]) => {
        setCoupons(couponRes.items);
        setConfig(configRes);
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const now = Date.now();
  const isExpired = (coupon: Coupon) => new Date(coupon.expiresAt).getTime() <= now;

  const stats = useMemo(() => {
    let active = 0;
    let expired = 0;
    let paused = 0;
    for (const coupon of coupons) {
      if (isExpired(coupon)) expired += 1;
      else if (coupon.isActive) active += 1;
      else paused += 1;
    }
    return { active, expired, paused };
  }, [coupons, now]);

  const openCreate = () => {
    setEditing(null);
    setForm(blankForm());
    setFormError('');
    setEditorOpen(true);
  };

  const openEdit = (coupon: Coupon) => {
    setEditing(coupon);
    setForm(formFromCoupon(coupon));
    setFormError('');
    setEditorOpen(true);
  };

  const closeEditor = () => {
    if (saving) return;
    setEditorOpen(false);
    setEditing(null);
    setFormError('');
  };

  const update = <K extends keyof CouponForm>(key: K, value: CouponForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (formError) setFormError('');
  };

  const handleSave = async () => {
    setFormError('');
    const code = form.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
      setFormError(pick('Coupon code must be 3–24 letters, numbers, hyphens or underscores.', 'يجب أن يتكون الكود من 3–24 حرفًا أو رقمًا أو شرطة.'));
      return;
    }
    if (form.descriptionEn.trim().length < 2 || form.descriptionAr.trim().length < 2) {
      setFormError(pick('Add a short description in both languages.', 'أضف وصفًا قصيرًا باللغتين.'));
      return;
    }
    if (!(Number(form.value) > 0)) {
      setFormError(pick('Discount value must be greater than zero.', 'يجب أن تكون قيمة الخصم أكبر من صفر.'));
      return;
    }
    if (form.type === 'PERCENT' && Number(form.value) > 100) {
      setFormError(pick('Percentage discounts cannot exceed 100%.', 'لا يمكن أن يتجاوز الخصم 100%.'));
      return;
    }
    if (!form.expiresAt) {
      setFormError(pick('Choose an expiry date.', 'اختر تاريخ الانتهاء.'));
      return;
    }

    const payload = {
      code,
      descriptionEn: form.descriptionEn.trim(),
      descriptionAr: form.descriptionAr.trim(),
      type: form.type,
      value: Number(form.value),
      minOrderAmount: Math.max(0, Number(form.minOrderAmount) || 0),
      maxDiscount: Number(form.maxDiscount) > 0 ? Number(form.maxDiscount) : null,
      usageLimit: Number(form.usageLimit) > 0 ? Math.round(Number(form.usageLimit)) : null,
      isActive: form.isActive,
      expiresAt: new Date(`${form.expiresAt}T23:59:59`).toISOString(),
    };

    setSaving(true);
    try {
      if (editing) {
        const res = await api.patch<{ coupon: Coupon }>(`/admin/coupons/${editing.id}`, payload);
        setCoupons((prev) => prev.map((coupon) => (coupon.id === res.coupon.id ? res.coupon : coupon)));
      } else {
        const res = await api.post<{ coupon: Coupon }>('/admin/coupons', payload);
        setCoupons((prev) => [res.coupon, ...prev]);
      }
      toast.success(t('couponsSaved'));
      setEditorOpen(false);
      setEditing(null);
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : t('errorGeneric'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (coupon: Coupon) => {
    setBusyId(coupon.id);
    try {
      const res = await api.patch<{ coupon: Coupon }>(`/admin/coupons/${coupon.id}`, { isActive: !coupon.isActive });
      setCoupons((prev) => prev.map((item) => (item.id === coupon.id ? res.coupon : item)));
      toast.success(res.coupon.isActive ? t('couponsToggleOn') : t('couponsToggleOff'));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t('errorGeneric'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (coupon: Coupon) => {
    if (demoMode) {
      toast.info(t('couponsDeleteLocked'));
      return;
    }
    if (!window.confirm(t('couponsDeleteConfirm', { code: coupon.code }))) return;
    setDeletingId(coupon.id);
    try {
      await api.delete(`/admin/coupons/${coupon.id}`);
      setCoupons((prev) => prev.filter((item) => item.id !== coupon.id));
      toast.success(t('couponsDeleted'));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t('errorGeneric'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="admin-coupons">
      <div className="admin-page-head">
        <div>
          <span className="eyebrow">{t('adminCoupons')}</span>
          <h1>{t('couponsTitle')}</h1>
          <p>{t('couponsSubtitle')}</p>
        </div>
        <div className="admin-head-actions">
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={17} /> {t('couponsAdd')}
          </button>
        </div>
      </div>

      <div className="coupon-stat-row">
        <div className="glass-card coupon-stat tone-emerald">
          <span className="coupon-stat-icon">
            <TicketPercent size={19} />
          </span>
          <strong className="tabular">{stats.active}</strong>
          <small>{t('couponsActive')}</small>
        </div>
        <div className="glass-card coupon-stat tone-amber">
          <span className="coupon-stat-icon">
            <Clock3 size={19} />
          </span>
          <strong className="tabular">{stats.paused}</strong>
          <small>{t('couponsInactive')}</small>
        </div>
        <div className="glass-card coupon-stat tone-coral">
          <span className="coupon-stat-icon">
            <CalendarDays size={19} />
          </span>
          <strong className="tabular">{stats.expired}</strong>
          <small>{t('couponsExpired')}</small>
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
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="skeleton-row">
                <span className="skeleton skeleton-line w-20" />
                <span className="skeleton skeleton-line w-40" />
                <span className="skeleton skeleton-line w-20" />
              </div>
            ))}
          </div>
        ) : coupons.length === 0 ? (
          <div className="empty-panel">
            <span className="empty-orb">
              <TicketPercent size={28} />
            </span>
            <h3>{t('couponsEmpty')}</h3>
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              <Plus size={16} /> {t('couponsAdd')}
            </button>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="data-table coupons-table">
              <thead>
                <tr>
                  <th>{t('couponsCode')}</th>
                  <th>{t('couponsType')}</th>
                  <th>{t('couponsMinOrder')}</th>
                  <th>{t('couponsUsageLimit')}</th>
                  <th>{t('couponsExpires')}</th>
                  <th>{t('couponsStatus')}</th>
                  <th className="right">{t('colAction')}</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((coupon) => {
                  const expired = isExpired(coupon);
                  const status = expired
                    ? { label: t('couponsExpired'), className: 'tone-coral' }
                    : coupon.isActive
                      ? { label: t('couponsActive'), className: 'tone-emerald' }
                      : { label: t('couponsInactive'), className: 'tone-muted' };
                  const usagePercent = coupon.usageLimit
                    ? Math.min(100, (coupon.usedCount / coupon.usageLimit) * 100)
                    : Math.min(100, coupon.usedCount);
                  return (
                    <tr key={coupon.id}>
                      <td>
                        <div className="coupon-code-cell">
                          <span className="coupon-code-chip">{coupon.code}</span>
                          <small>{pick(coupon.descriptionEn, coupon.descriptionAr)}</small>
                        </div>
                      </td>
                      <td>
                        <strong className="coupon-value">
                          {coupon.type === 'PERCENT' ? `${coupon.value}%` : formatMoney(coupon.value, { decimals: false })}
                        </strong>
                        <small className="coupon-type-label">
                          {coupon.type === 'PERCENT' ? t('couponsPercent') : t('couponsFixed')}
                        </small>
                      </td>
                      <td className="tabular">
                        {coupon.minOrderAmount > 0 ? formatMoney(coupon.minOrderAmount, { decimals: false }) : '—'}
                        {coupon.maxDiscount ? (
                          <small className="cell-sub">
                            {pick('Max', 'أقصى')} {formatMoney(coupon.maxDiscount, { decimals: false })}
                          </small>
                        ) : null}
                      </td>
                      <td>
                        <div className="usage-cell">
                          <span className="tabular">
                            {coupon.usageLimit
                              ? t('couponsUsage', { used: formatNumber(coupon.usedCount), limit: formatNumber(coupon.usageLimit) })
                              : `${formatNumber(coupon.usedCount)} / ${t('couponsUnlimited')}`}
                          </span>
                          <span className="usage-bar">
                            <span style={{ width: `${usagePercent}%` }} />
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className="date-cell">{formatDate(coupon.expiresAt, lang)}</span>
                      </td>
                      <td>
                        <span className={`status-badge tone-${status.className.replace('tone-', '')}`}>{status.label}</span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className={cn('toggle-switch', coupon.isActive && 'is-on')}
                            onClick={() => void handleToggle(coupon)}
                            disabled={busyId === coupon.id}
                            aria-label={coupon.isActive ? t('couponsInactive') : t('couponsActive')}
                            aria-pressed={coupon.isActive}
                            title={coupon.isActive ? t('couponsToggleOff') : t('couponsToggleOn')}
                          >
                            <span />
                          </button>
                          <button type="button" className="icon-btn soft" onClick={() => openEdit(coupon)} title={t('couponsEdit')} aria-label={t('couponsEdit')}>
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            className={cn('icon-btn soft danger', demoMode && 'is-locked')}
                            onClick={() => void handleDelete(coupon)}
                            disabled={demoMode || deletingId === coupon.id}
                            title={demoMode ? t('couponsDeleteLocked') : t('delete')}
                            aria-label={t('delete')}
                          >
                            {deletingId === coupon.id ? <Loader2 size={15} className="spin" /> : demoMode ? <Lock size={15} /> : <Trash2 size={15} />}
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
        open={editorOpen}
        title={editing ? t('couponsEdit') : t('couponsAdd')}
        subtitle={pick('Codes are validated on the API at checkout.', 'يتم التحقق من الأكواد في الـ API عند الدفع.')}
        onClose={closeEditor}
        size="lg"
        footer={
          <>
            <span className="modal-foot-note">{form.code ? form.code.toUpperCase() : '—'}</span>
            <div className="modal-foot-actions">
              <button type="button" className="btn btn-ghost" onClick={closeEditor} disabled={saving}>
                {t('cancel')}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void handleSave()} disabled={saving}>
                {saving ? <Loader2 size={16} className="spin" /> : <Check size={16} />}
                {saving ? t('couponsSaving') : t('couponsSave')}
              </button>
            </div>
          </>
        }
      >
        <div className="coupon-form">
          {formError && (
            <div className="form-alert error" role="alert">
              {formError}
            </div>
          )}
          <div className="form-grid two">
            <label className="field">
              <span className="field-label">{t('couponsCode')}</span>
              <input
                type="text"
                value={form.code}
                onChange={(event) => update('code', event.target.value.toUpperCase())}
                placeholder="SUMMER15"
                maxLength={24}
              />
            </label>
            <label className="field">
              <span className="field-label">{t('couponsType')}</span>
              <select value={form.type} onChange={(event) => update('type', event.target.value as CouponForm['type'])}>
                <option value="PERCENT">{t('couponsPercent')}</option>
                <option value="FIXED">{t('couponsFixed')}</option>
              </select>
            </label>
            <label className="field span-2">
              <span className="field-label">{t('couponsDescEn')}</span>
              <input type="text" value={form.descriptionEn} onChange={(event) => update('descriptionEn', event.target.value)} />
            </label>
            <label className="field span-2">
              <span className="field-label">{t('couponsDescAr')}</span>
              <input dir="rtl" type="text" value={form.descriptionAr} onChange={(event) => update('descriptionAr', event.target.value)} />
            </label>
          </div>

          <div className="form-grid four">
            <label className="field">
              <span className="field-label">
                {t('couponsValue')} {form.type === 'PERCENT' ? '(%)' : '($)'}
              </span>
              <input type="number" min={0} step="0.01" value={form.value} onChange={(event) => update('value', Number(event.target.value))} />
            </label>
            <label className="field">
              <span className="field-label">{t('couponsMinOrder')}</span>
              <input type="number" min={0} step="0.01" value={form.minOrderAmount} onChange={(event) => update('minOrderAmount', Number(event.target.value))} />
            </label>
            <label className="field">
              <span className="field-label">{t('couponsMaxDiscount')}</span>
              <input type="number" min={0} step="0.01" value={form.maxDiscount} onChange={(event) => update('maxDiscount', Number(event.target.value))} />
              <small className="field-help">{pick('0 = no cap', '0 = بلا حد أقصى')}</small>
            </label>
            <label className="field">
              <span className="field-label">{t('couponsUsageLimit')}</span>
              <input type="number" min={0} value={form.usageLimit} onChange={(event) => update('usageLimit', Number(event.target.value))} />
              <small className="field-help">{pick('0 = unlimited', '0 = غير محدود')}</small>
            </label>
          </div>

          <div className="form-grid two">
            <label className="field">
              <span className="field-label">{t('couponsExpires')}</span>
              <input type="date" value={form.expiresAt} onChange={(event) => update('expiresAt', event.target.value)} />
            </label>
            <div className="field">
              <span className="field-label">{t('couponsStatus')}</span>
              <label className="toggle-row panel-toggle">
                <span>{form.isActive ? t('couponsActive') : t('couponsInactive')}</span>
                <input type="checkbox" checked={form.isActive} onChange={(event) => update('isActive', event.target.checked)} />
                <span className="toggle-ui" />
              </label>
            </div>
          </div>

          <div className="coupon-preview">
            <span className="coupon-preview-icon">
              <TicketPercent size={22} />
            </span>
            <div>
              <strong>{form.code || 'YOURCODE'}</strong>
              <span>
                {form.type === 'PERCENT' ? `${form.value || 0}% ${pick('off', 'خصم')}` : `${formatMoney(form.value || 0, { decimals: false })} ${pick('off', 'خصم')}`}
                {form.minOrderAmount > 0 ? ` · ${t('couponsMinOrderShort', { amount: formatMoney(form.minOrderAmount, { decimals: false }) })}` : ''}
              </span>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
