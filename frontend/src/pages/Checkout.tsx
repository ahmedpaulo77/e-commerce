import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Check,
  CreditCard,
  Landmark,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  TicketPercent,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import { ApiError, api } from '../lib/api';
import type { Coupon, Order, PaymentMethod, ShippingZone } from '../types';
import { useLang } from '../i18n';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { SmartImage } from '../components/SmartImage';
import { cn, formatMoney } from '../lib/format';

interface AppliedCoupon {
  code: string;
  discount: number;
  descriptionEn: string;
  descriptionAr: string;
  subtotal: number;
}

type FieldKey = 'customerName' | 'customerEmail' | 'customerPhone' | 'addressLine' | 'zoneId' | 'paymentReference';

export default function Checkout() {
  const navigate = useNavigate();
  const { pick, t } = useLang();
  const { items, subtotal, count, clearCart } = useCart();
  const { user } = useAuth();
  const toast = useToast();

  const [zones, setZones] = useState<ShippingZone[]>([]);
  const [zonesLoading, setZonesLoading] = useState(true);
  const [zonesError, setZonesError] = useState(false);
  const [zoneId, setZoneId] = useState('');
  const [form, setForm] = useState({
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    addressLine: '',
    notes: '',
    paymentMethod: 'COD' as PaymentMethod,
    paymentReference: '',
  });
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponMessage, setCouponMessage] = useState('');
  const [couponError, setCouponError] = useState('');
  const [placing, setPlacing] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  const loadZones = () => {
    setZonesLoading(true);
    setZonesError(false);
    api
      .get<{ items: ShippingZone[] }>('/shipping-zones')
      .then((res) => setZones(res.items))
      .catch(() => setZonesError(true))
      .finally(() => setZonesLoading(false));
  };

  useEffect(() => {
    loadZones();
  }, []);

  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      customerName: prev.customerName || user.name,
      customerEmail: prev.customerEmail || user.email,
      customerPhone: prev.customerPhone || user.phone || '',
    }));
  }, [user]);

  useEffect(() => {
    if (appliedCoupon && Math.abs(appliedCoupon.subtotal - subtotal) > 0.001) {
      setAppliedCoupon(null);
      setCouponMessage(pick('Your cart changed — reapply the promo code.', 'تغيّرت سلتك — أعد تطبيق كود الخصم.'));
    }
  }, [subtotal, appliedCoupon, pick]);

  const selectedZone = useMemo(() => zones.find((zone) => zone.id === zoneId) ?? null, [zones, zoneId]);

  const shippingFee = useMemo(() => {
    if (!selectedZone) return 0;
    if (selectedZone.freeAbove !== null && subtotal >= selectedZone.freeAbove) return 0;
    return selectedZone.fee;
  }, [selectedZone, subtotal]);

  const discount = appliedCoupon?.discount ?? 0;
  const total = Math.max(0, Math.round((subtotal - discount + shippingFee) * 100) / 100);

  const freeShippingGap = useMemo(() => {
    if (!selectedZone || selectedZone.freeAbove === null) return null;
    return Math.max(0, Math.round((selectedZone.freeAbove - subtotal) * 100) / 100);
  }, [selectedZone, subtotal]);

  const errors: Partial<Record<FieldKey, string>> = {};
  if (form.customerName.trim().length < 2) errors.customerName = pick('Please enter your full name.', 'يرجى إدخال اسمك الكامل.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.customerEmail.trim()))
    errors.customerEmail = pick('Enter a valid email address.', 'أدخل بريدًا إلكترونيًا صحيحًا.');
  if (form.customerPhone.trim().length < 7) errors.customerPhone = pick('Enter a valid phone number.', 'أدخل رقم هاتف صحيحًا.');
  if (form.addressLine.trim().length < 8) errors.addressLine = pick('Enter a complete delivery address.', 'أدخل عنوان توصيل كاملًا.');
  if (!zoneId) errors.zoneId = pick('Choose your delivery city.', 'اختر مدينة التوصيل.');
  if (form.paymentMethod === 'INSTAPAY' && form.paymentReference.trim().length < 4)
    errors.paymentReference = pick('Add the InstaPay reference (min. 4 characters).', 'أضف مرجع إنستاباي (4 أحرف على الأقل).');

  const errorCount = Object.keys(errors).length;

  const updateField = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (submitError) setSubmitError('');
  };

  const couponErrorText = (error: unknown) => {
    const code = error instanceof ApiError ? error.code : '';
    switch (code) {
      case 'COUPON_EXPIRED':
        return pick('This coupon has expired.', 'انتهت صلاحية هذا الكوبون.');
      case 'COUPON_MIN_ORDER':
        return pick('Your subtotal is below this coupon’s minimum order.', 'مجموع طلبك أقل من الحد الأدنى لهذا الكوبون.');
      case 'COUPON_EXHAUSTED':
        return pick('This coupon has reached its usage limit.', 'وصل هذا الكوبون إلى حد الاستخدام.');
      case 'COUPON_INACTIVE':
        return pick('This coupon is currently paused.', 'هذا الكوبون متوقف مؤقتًا.');
      case 'COUPON_NOT_FOUND':
        return pick('We couldn’t find that coupon code.', 'لم نعثر على كود الخصم هذا.');
      default:
        return t('checkoutCouponError');
    }
  };

  const applyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    setCouponMessage('');
    setCouponError('');
    if (!code) {
      setCouponError(pick('Enter a promo code first.', 'أدخل كود الخصم أولًا.'));
      return;
    }
    setCouponBusy(true);
    try {
      const res = await api.post<{ valid: boolean; coupon: Coupon & { discount: number }; discount: number }>(
        '/coupons/validate',
        { code, subtotal }
      );
      setAppliedCoupon({
        code: res.coupon.code,
        discount: res.discount,
        descriptionEn: res.coupon.descriptionEn,
        descriptionAr: res.coupon.descriptionAr,
        subtotal,
      });
      setCouponInput('');
      toast.success(t('checkoutCouponApplied', { code: res.coupon.code, amount: formatMoney(res.discount) }));
    } catch (error) {
      setCouponError(couponErrorText(error));
    } finally {
      setCouponBusy(false);
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponError('');
    setCouponMessage('');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setShowErrors(true);
    setSubmitError('');
    if (errorCount > 0 || items.length === 0) return;
    if (!selectedZone) return;

    setPlacing(true);
    try {
      const res = await api.post<{ order: Order }>('/orders', {
        customerName: form.customerName.trim(),
        customerEmail: form.customerEmail.trim(),
        customerPhone: form.customerPhone.trim(),
        addressLine: form.addressLine.trim(),
        city: selectedZone.cityEn,
        zoneId: selectedZone.id,
        notes: form.notes.trim() || null,
        paymentMethod: form.paymentMethod,
        paymentReference: form.paymentMethod === 'COD' ? null : form.paymentReference.trim() || null,
        couponCode: appliedCoupon?.code ?? null,
        items: items.map((item) => ({ variantId: item.variantId, quantity: item.quantity })),
      });
      clearCart();
      toast.success(t('checkoutSuccess'));
      navigate(`/track?order=${encodeURIComponent(res.order.orderNumber)}`, {
        replace: true,
        state: { justPlaced: true, contact: form.customerEmail.trim() },
      });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code.startsWith('COUPON_')) {
          setAppliedCoupon(null);
          setCouponError(couponErrorText(error));
        }
        setSubmitError(error.message);
      } else {
        setSubmitError(t('errorGeneric'));
      }
    } finally {
      setPlacing(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="container checkout-page">
        <div className="empty-panel tall">
          <span className="empty-orb">
            <ShoppingBag size={30} />
          </span>
          <h2>{t('checkoutEmptyTitle')}</h2>
          <p>{t('checkoutEmptyText')}</p>
          <Link to="/shop" className="btn btn-primary">
            {t('cartStartShopping')}
            <ArrowRight size={17} className="flip-rtl" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="checkout-page">
      <section className="page-hero compact">
        <div className="container page-hero-inner">
          <div>
            <span className="eyebrow">{t('cartTitle')}</span>
            <h1>{t('checkoutTitle')}</h1>
            <p>{t('checkoutSubtitle')}</p>
          </div>
          <div className="checkout-steps">
            <span className="is-done">
              <i>1</i> {t('checkoutStep1')}
            </span>
            <span className="is-current">
              <i>2</i> {t('checkoutStep2')}
            </span>
            <span>
              <i>3</i> {t('checkoutStep3')}
            </span>
          </div>
        </div>
      </section>

      <form className="container checkout-layout" onSubmit={handleSubmit} noValidate>
        <div className="checkout-main">
          <section className="panel checkout-panel">
            <div className="panel-heading">
              <span className="step-bubble">1</span>
              <div>
                <h2>{t('checkoutContact')}</h2>
                <p>{pick('We’ll only contact you about this order.', 'سنتواصل معك فقط بخصوص هذا الطلب.')}</p>
              </div>
            </div>
            <div className="form-grid two">
              <label className={cn('field', showErrors && errors.customerName && 'has-error')}>
                <span className="field-label">
                  <UserRound size={14} /> {t('checkoutFullName')}
                </span>
                <input
                  type="text"
                  autoComplete="name"
                  value={form.customerName}
                  onChange={(event) => updateField('customerName', event.target.value)}
                  placeholder={pick('e.g. Omar Hassan', 'مثال: عمر حسن')}
                />
                {showErrors && errors.customerName && <small className="field-error">{errors.customerName}</small>}
              </label>
              <label className={cn('field', showErrors && errors.customerEmail && 'has-error')}>
                <span className="field-label">
                  <Mail size={14} /> {t('checkoutEmail')}
                </span>
                <input
                  type="email"
                  autoComplete="email"
                  value={form.customerEmail}
                  onChange={(event) => updateField('customerEmail', event.target.value)}
                  placeholder="you@example.com"
                />
                {showErrors && errors.customerEmail && <small className="field-error">{errors.customerEmail}</small>}
              </label>
              <label className={cn('field span-2', showErrors && errors.customerPhone && 'has-error')}>
                <span className="field-label">
                  <Phone size={14} /> {t('checkoutPhone')}
                </span>
                <input
                  type="tel"
                  autoComplete="tel"
                  value={form.customerPhone}
                  onChange={(event) => updateField('customerPhone', event.target.value)}
                  placeholder="+20 100 555 0184"
                />
                {showErrors && errors.customerPhone && <small className="field-error">{errors.customerPhone}</small>}
              </label>
            </div>
          </section>

          <section className="panel checkout-panel">
            <div className="panel-heading">
              <span className="step-bubble">2</span>
              <div>
                <h2>{t('checkoutAddressTitle')}</h2>
                <p>{pick('Choose a city to see live delivery fees and timing.', 'اختر المدينة لمشاهدة رسوم التوصيل والمدة مباشرة.')}</p>
              </div>
            </div>
            <div className="form-grid two">
              <label className={cn('field span-2', showErrors && errors.addressLine && 'has-error')}>
                <span className="field-label">
                  <MapPin size={14} /> {t('checkoutAddress')}
                </span>
                <input
                  type="text"
                  autoComplete="street-address"
                  value={form.addressLine}
                  onChange={(event) => updateField('addressLine', event.target.value)}
                  placeholder={t('checkoutAddressPlaceholder')}
                />
                {showErrors && errors.addressLine && <small className="field-error">{errors.addressLine}</small>}
              </label>

              <label className={cn('field', showErrors && errors.zoneId && 'has-error')}>
                <span className="field-label">
                  <MapPin size={14} /> {t('checkoutCity')}
                </span>
                <select
                  value={zoneId}
                  onChange={(event) => {
                    setZoneId(event.target.value);
                    if (submitError) setSubmitError('');
                  }}
                  disabled={zonesLoading || zonesError}
                >
                  <option value="">
                    {zonesLoading ? t('loading') : zonesError ? t('errorGeneric') : t('checkoutSelectCity')}
                  </option>
                  {zones.map((zone) => (
                    <option key={zone.id} value={zone.id}>
                      {pick(zone.cityEn, zone.cityAr)} — {formatMoney(zone.fee)}
                    </option>
                  ))}
                </select>
                {showErrors && errors.zoneId && <small className="field-error">{errors.zoneId}</small>}
                {zonesError && (
                  <button type="button" className="text-btn" onClick={loadZones}>
                    {t('retry')}
                  </button>
                )}
              </label>

              <label className="field">
                <span className="field-label">
                  <MessageSquare size={14} /> {t('checkoutNotes')} <em>({t('optional')})</em>
                </span>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(event) => updateField('notes', event.target.value)}
                  placeholder={t('checkoutNotesPlaceholder')}
                />
              </label>
            </div>

            {selectedZone && (
              <div className="shipping-quote">
                <div className="shipping-quote-icon">
                  <Truck size={19} />
                </div>
                <div className="shipping-quote-copy">
                  <strong>
                    {pick(selectedZone.cityEn, selectedZone.cityAr)} · {selectedZone.etaDays}
                  </strong>
                  <span>
                    {pick(selectedZone.regionEn, selectedZone.regionAr)} ·{' '}
                    {shippingFee === 0
                      ? t('checkoutFree')
                      : formatMoney(selectedZone.fee)}{' '}
                    {selectedZone.freeAbove !== null && (
                      <>
                        · {pick('Free over', 'مجاني فوق')} {formatMoney(selectedZone.freeAbove, { decimals: false })}
                      </>
                    )}
                  </span>
                </div>
                <span className="shipping-quote-fee">{shippingFee === 0 ? t('checkoutFree') : formatMoney(shippingFee)}</span>
              </div>
            )}
            {selectedZone && freeShippingGap !== null && (
              <p className={cn('free-ship-note', freeShippingGap === 0 && 'is-unlocked')}>
                {freeShippingGap === 0 ? (
                  <>
                    <Check size={15} /> {t('checkoutFreeUnlocked', { city: pick(selectedZone.cityEn, selectedZone.cityAr) })}
                  </>
                ) : (
                  <>
                    <Truck size={15} />{' '}
                    {t('checkoutAddMoreForFree', {
                      amount: formatMoney(freeShippingGap),
                      city: pick(selectedZone.cityEn, selectedZone.cityAr),
                    })}
                  </>
                )}
              </p>
            )}
          </section>

          <section className="panel checkout-panel">
            <div className="panel-heading">
              <span className="step-bubble">3</span>
              <div>
                <h2>{t('checkoutPayment')}</h2>
                <p>{pick('Choose how you’d like to pay. No online card details needed.', 'اختر طريقة الدفع المناسبة. لا نطلب بيانات بطاقة عبر الإنترنت.')}</p>
              </div>
            </div>

            <div className="pay-options">
              {(
                [
                  {
                    id: 'COD' as PaymentMethod,
                    icon: Banknote,
                    label: t('checkoutCod'),
                    text: t('checkoutCodText'),
                    tone: 'emerald',
                  },
                  {
                    id: 'BANK_TRANSFER' as PaymentMethod,
                    icon: Landmark,
                    label: t('checkoutBankTransfer'),
                    text: t('checkoutBankTransferText'),
                    tone: 'cobalt',
                  },
                  {
                    id: 'INSTAPAY' as PaymentMethod,
                    icon: Smartphone,
                    label: t('checkoutInstapay'),
                    text: t('checkoutInstapayText'),
                    tone: 'amber',
                  },
                ] as const
              ).map((option) => {
                const Icon = option.icon;
                const active = form.paymentMethod === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={cn('pay-option', active && 'is-active')}
                    onClick={() => {
                      updateField('paymentMethod', option.id);
                      if (option.id === 'COD') updateField('paymentReference', '');
                    }}
                    aria-pressed={active}
                  >
                    <span className={cn('pay-icon', `tone-${option.tone}`)}>
                      <Icon size={20} />
                    </span>
                    <span className="pay-copy">
                      <strong>{option.label}</strong>
                      <small>{option.text}</small>
                    </span>
                    <span className="pay-radio">{active && <span />}</span>
                  </button>
                );
              })}
            </div>

            {form.paymentMethod !== 'COD' && (
              <label className={cn('field payment-ref-field', showErrors && errors.paymentReference && 'has-error')}>
                <span className="field-label">
                  <CreditCard size={14} /> {t('checkoutPaymentRef')}{' '}
                  {form.paymentMethod === 'BANK_TRANSFER' && <em>({t('optional')})</em>}
                </span>
                <input
                  type="text"
                  value={form.paymentReference}
                  onChange={(event) => updateField('paymentReference', event.target.value)}
                  placeholder={
                    form.paymentMethod === 'INSTAPAY' ? t('checkoutInstaRefPlaceholder') : t('checkoutBankRefPlaceholder')
                  }
                />
                <small className="field-help">
                  {form.paymentMethod === 'INSTAPAY' ? t('checkoutRefHelpInsta') : t('checkoutRefHelpBank')}
                </small>
                {showErrors && errors.paymentReference && <small className="field-error">{errors.paymentReference}</small>}
              </label>
            )}
          </section>
        </div>

        <aside className="checkout-aside">
          <div className="panel order-summary-card">
            <div className="order-summary-head">
              <h2>{t('checkoutOrderSummary')}</h2>
              <span>{t('cartItems', { count })}</span>
            </div>

            <div className="order-summary-items">
              {items.map((item) => (
                <div className="summary-item" key={item.variantId}>
                  <div className="summary-item-image">
                    <SmartImage src={item.imageUrl} alt={pick(item.nameEn, item.nameAr)} />
                    <span className="summary-qty">{item.quantity}</span>
                  </div>
                  <div className="summary-item-copy">
                    <strong>{pick(item.nameEn, item.nameAr)}</strong>
                    <span>
                      <i className="swatch-dot xs" style={{ background: item.colorHex }} />
                      {pick(item.variantLabelEn, item.variantLabelAr)}
                    </span>
                  </div>
                  <span className="summary-item-price tabular">{formatMoney(item.price * item.quantity)}</span>
                </div>
              ))}
            </div>

            <div className="coupon-box">
              <span className="coupon-box-label">
                <TicketPercent size={15} /> {t('checkoutCoupon')}
              </span>
              {appliedCoupon ? (
                <div className="coupon-applied">
                  <div>
                    <strong>
                      <Check size={14} /> {appliedCoupon.code}
                    </strong>
                    <small>{pick(appliedCoupon.descriptionEn, appliedCoupon.descriptionAr)}</small>
                  </div>
                  <button type="button" onClick={removeCoupon} aria-label={t('checkoutRemoveCoupon')}>
                    <X size={16} />
                  </button>
                </div>
              ) : (
                <div className="coupon-entry">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(event) => {
                      setCouponInput(event.target.value.toUpperCase());
                      if (couponError) setCouponError('');
                      if (couponMessage) setCouponMessage('');
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        void applyCoupon();
                      }
                    }}
                    placeholder={t('checkoutCouponPlaceholder')}
                    aria-label={t('checkoutCoupon')}
                  />
                  <button type="button" className="btn btn-ink btn-sm" onClick={() => void applyCoupon()} disabled={couponBusy}>
                    {couponBusy ? t('checkoutApplying') : t('checkoutApplyCoupon')}
                  </button>
                </div>
              )}
              {couponError && <small className="coupon-feedback error">{couponError}</small>}
              {couponMessage && !couponError && <small className="coupon-feedback info">{couponMessage}</small>}
              {!appliedCoupon && !couponError && !couponMessage && (
                <small className="coupon-hint">{pick('Try WELCOME10 or TECH15', 'جرّب WELCOME10 أو TECH15')}</small>
              )}
            </div>

            <div className="summary-totals">
              <div>
                <span>{t('checkoutItemsCount', { count })}</span>
                <span className="tabular">{formatMoney(subtotal)}</span>
              </div>
              <div>
                <span>{t('checkoutShipping')}</span>
                <span className="tabular">
                  {!selectedZone ? (
                    <em>{pick('Select city', 'اختر المدينة')}</em>
                  ) : shippingFee === 0 ? (
                    <b className="text-emerald">{t('checkoutFree')}</b>
                  ) : (
                    formatMoney(shippingFee)
                  )}
                </span>
              </div>
              {discount > 0 && (
                <div className="discount-row">
                  <span>
                    {t('checkoutDiscount')} · {appliedCoupon?.code}
                  </span>
                  <span className="tabular">−{formatMoney(discount)}</span>
                </div>
              )}
              <div className="total-row">
                <span>{t('checkoutTotal')}</span>
                <strong className="tabular">{formatMoney(total)}</strong>
              </div>
            </div>

            {submitError && (
              <div className="form-alert error" role="alert">
                {submitError}
              </div>
            )}
            {showErrors && errorCount > 0 && (
              <div className="form-alert error" role="alert">
                {pick('Please fix the highlighted fields above.', 'يرجى تصحيح الحقول المحددة أعلاه.')}
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={placing}>
              {placing ? <Loader2 size={18} className="spin" /> : <Lock size={17} />}
              {placing ? t('checkoutPlacing') : t('checkoutPlaceOrder')}
              {!placing && <ArrowRight size={18} className="flip-rtl" />}
            </button>
            <p className="secure-note">
              <ShieldCheck size={14} /> {t('checkoutSecure')}
            </p>
            <Link to="/shop" className="continue-link">
              <ArrowLeft size={14} className="flip-rtl" /> {t('checkoutBackToCart')}
            </Link>
          </div>
        </aside>
      </form>
    </div>
  );
}
