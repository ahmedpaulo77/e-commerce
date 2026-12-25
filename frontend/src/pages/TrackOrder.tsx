import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CircleX,
  ClipboardCheck,
  Clock3,
  CreditCard,
  Loader2,
  Mail,
  MapPin,
  Package,
  PackageCheck,
  PackageSearch,
  Phone,
  RotateCcw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { ApiError, api } from '../lib/api';
import type { Order, OrderStatus } from '../types';
import { useLang, type TranslationKey } from '../i18n';
import { SmartImage } from '../components/SmartImage';
import { cn, formatDate, formatDateTime, formatMoney } from '../lib/format';

const STATUS_META: Record<
  OrderStatus,
  { labelKey: TranslationKey; textKey: TranslationKey; icon: typeof Package; tone: string }
> = {
  NEW: { labelKey: 'trackStatusNew', textKey: 'trackStatusNewText', icon: ClipboardCheck, tone: 'cobalt' },
  PROCESSING: { labelKey: 'trackStatusProcessing', textKey: 'trackStatusProcessingText', icon: Package, tone: 'amber' },
  SHIPPED: { labelKey: 'trackStatusShipped', textKey: 'trackStatusShippedText', icon: Truck, tone: 'violet' },
  DELIVERED: { labelKey: 'trackStatusDelivered', textKey: 'trackStatusDeliveredText', icon: PackageCheck, tone: 'emerald' },
  CANCELLED: { labelKey: 'trackStatusCancelled', textKey: 'trackStatusCancelledText', icon: CircleX, tone: 'coral' },
};

const FLOW: OrderStatus[] = ['NEW', 'PROCESSING', 'SHIPPED', 'DELIVERED'];

interface DemoOrder {
  orderNumber: string;
  status: OrderStatus;
  city: string;
  createdAt: string;
  demoContact: string;
}

export default function TrackOrder() {
  const { pick, t, lang } = useLang();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const orderParam = (searchParams.get('order') ?? '').trim();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [failed, setFailed] = useState(false);
  const [demoOrders, setDemoOrders] = useState<DemoOrder[]>([]);
  const [input, setInput] = useState(orderParam);
  const stateContact = ((location.state as { contact?: string } | null)?.contact ?? '').trim();
  const [contactInput, setContactInput] = useState(stateContact);
  const [contact, setContact] = useState(stateContact);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    setInput(orderParam);
  }, [orderParam]);

  useEffect(() => {
    api
      .get<{ items: DemoOrder[] }>('/orders/demo')
      .then((res) => setDemoOrders(res.items.slice(0, 4)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!orderParam || !contact) {
      setOrder(null);
      setNotFound(false);
      setFailed(false);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setNotFound(false);
    setFailed(false);
    const params = new URLSearchParams({ contact });
    api
      .get<{ order: Order }>(`/orders/track/${encodeURIComponent(orderParam.toUpperCase())}?${params.toString()}`)
      .then((res) => {
        if (active) setOrder(res.order);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setOrder(null);
        if (error instanceof ApiError && (error.status === 404 || error.status === 400)) setNotFound(true);
        else setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderParam, contact, reloadToken]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const value = input.trim().toUpperCase();
    const contactValue = contactInput.trim();
    if (!value || !contactValue) return;
    const sameOrder = value === orderParam.toUpperCase();
    setContact(contactValue);
    if (sameOrder && contactValue === contact) {
      setReloadToken((token) => token + 1);
    } else if (!sameOrder) {
      setSearchParams({ order: value }, { replace: true });
    }
  };

  const pickDemo = (orderNumber: string, demoContact: string) => {
    setInput(orderNumber);
    setContactInput(demoContact);
    setContact(demoContact);
    if (orderParam.toUpperCase() === orderNumber.toUpperCase()) {
      setReloadToken((token) => token + 1);
    } else {
      setSearchParams({ order: orderNumber }, { replace: true });
    }
  };

  const meta = order ? STATUS_META[order.status] : null;
  const StatusIcon = meta?.icon;
  const currentIndex = order && order.status !== 'CANCELLED' ? FLOW.indexOf(order.status) : -1;
  const justPlaced = Boolean((location.state as { justPlaced?: boolean } | null)?.justPlaced);

  const etaText = useMemo(() => {
    const raw = order?.zone?.etaDays;
    if (!raw) return pick('2–4 business days', '2–4 أيام عمل');
    return lang === 'ar' ? raw.replace(/business days?/i, 'أيام عمل') : raw;
  }, [order, lang, pick]);

  const history = useMemo(() => {
    if (!order) return [];
    return [...order.statusHistory].sort((a, b) => +new Date(a.at) - +new Date(b.at));
  }, [order]);

  const historyFor = (status: OrderStatus) => {
    const matches = history.filter((event) => event.status === status);
    return matches[matches.length - 1];
  };

  return (
    <div className="track-page">
      <section className="page-hero track-hero">
        <div className="container page-hero-inner">
          <div>
            <span className="eyebrow">{t('trackEyebrow')}</span>
            <h1>{t('trackTitle')}</h1>
            <p>{t('trackSubtitle')}</p>
          </div>
          <div className="track-hero-art" aria-hidden="true">
            <span className="track-art-card">
              <Package size={30} />
            </span>
            <span className="track-art-path" />
            <span className="track-art-dot">
              <Truck size={20} />
            </span>
          </div>
        </div>
      </section>

      <section className="container track-layout">
        <div className="track-search-card panel">
          <form className="track-form" onSubmit={handleSubmit}>
            <label className="field grow">
              <span className="field-label">{t('trackOrderNumber')}</span>
              <div className="track-input-wrap">
                <PackageSearch size={18} />
                <input
                  type="text"
                  value={input}
                  onChange={(event) => setInput(event.target.value.toUpperCase())}
                  placeholder={t('trackPlaceholder')}
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
            </label>
            <label className="field grow">
              <span className="field-label">{t('trackContactLabel')}</span>
              <div className="track-input-wrap">
                <Mail size={18} />
                <input
                  type="text"
                  value={contactInput}
                  onChange={(event) => setContactInput(event.target.value)}
                  placeholder={t('trackContactPlaceholder')}
                  autoComplete="on"
                  spellCheck={false}
                />
              </div>
            </label>
            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={loading || !input.trim() || !contactInput.trim()}
            >
              {loading ? <Loader2 size={18} className="spin" /> : <PackageSearch size={18} />}
              {loading ? t('trackTracking') : t('trackButton')}
            </button>
          </form>
          <p className="track-contact-hint">{t('trackContactHint')}</p>

          {demoOrders.length > 0 && (
            <div className="demo-orders">
              <span>{t('trackDemoOrders')}</span>
              <div className="demo-order-chips">
                {demoOrders.map((demo) => (
                  <button
                    key={demo.orderNumber}
                    type="button"
                    className={cn('demo-chip', order?.orderNumber === demo.orderNumber && 'is-active')}
                    onClick={() => pickDemo(demo.orderNumber, demo.demoContact)}
                    title={demo.demoContact}
                  >
                    <bdi>{demo.orderNumber}</bdi>
                    <small className={`status-dot-text tone-${STATUS_META[demo.status].tone}`}>
                      {t(STATUS_META[demo.status].labelKey)}
                    </small>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {!order && !loading && !notFound && !failed && (
          <div className="track-empty panel">
            <span className="empty-orb">
              <Truck size={30} />
            </span>
            <h2>{t('trackTitle')}</h2>
            <p>{t('trackSubtitle')}</p>
            <div className="track-empty-points">
              <span>
                <Check size={15} /> {pick('Live status from the operations dashboard', 'حالة مباشرة من لوحة العمليات')}
              </span>
              <span>
                <Check size={15} /> {pick('Every step time-stamped', 'كل خطوة موثقة بالتاريخ والوقت')}
              </span>
              <span>
                <Check size={15} /> {pick('Works for guest and account orders', 'يعمل لطلبات الضيوف والحسابات')}
              </span>
            </div>
          </div>
        )}

        {loading && (
          <div className="track-loading panel">
            <Loader2 size={26} className="spin" />
            <span>{t('trackTracking')}</span>
          </div>
        )}

        {(notFound || failed) && !loading && (
          <div className="empty-panel track-error-panel">
            <span className="empty-orb coral">
              <PackageSearch size={30} />
            </span>
            <h2>{t('trackNotFound')}</h2>
            <p>{t('trackNotFoundText')}</p>
            {demoOrders[0] && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => pickDemo(demoOrders[0].orderNumber, demoOrders[0].demoContact)}
              >
                {t('trackDemoOrders')} · {demoOrders[0].orderNumber}
              </button>
            )}
          </div>
        )}

        {order && meta && !loading && (
          <>
            {justPlaced && (
              <div className="order-success-banner" role="status">
                <span className="success-banner-icon">
                  <CheckCircle2 size={24} />
                </span>
                <div>
                  <strong>
                    {t('checkoutSuccess')} {pick('Your order number is', 'رقم طلبك هو')} <bdi>{order.orderNumber}</bdi>.
                  </strong>
                  <span>
                    {pick('Save this number — you can use it to track every step.', 'احفظ هذا الرقم — يمكنك استخدامه لتتبع كل خطوة.')}
                  </span>
                </div>
              </div>
            )}

            <section className="order-hero panel">
              <div className="order-hero-top">
                <div>
                  <span className="eyebrow">{t('trackOrderNumber')}</span>
                  <h2>
                    <bdi>{order.orderNumber}</bdi>
                  </h2>
                  <p>{t('trackPlacedOn', { date: formatDate(order.createdAt, lang, { hour: '2-digit', minute: '2-digit' }) })}</p>
                </div>
                <div className="order-hero-status-wrap">
                  <span className={`status-badge tone-${meta.tone}`}>
                    {StatusIcon && <StatusIcon size={15} />} {t(meta.labelKey)}
                  </span>
                  <strong>{t(meta.textKey)}</strong>
                </div>
              </div>

              {order.status === 'CANCELLED' ? (
                <div className="cancelled-rail">
                  <div className="track-step is-done tone-cobalt">
                    <span className="track-step-icon">
                      <ClipboardCheck size={19} />
                    </span>
                    <div>
                      <strong>{t('trackStatusNew')}</strong>
                      <small>{formatDateTime(order.createdAt, lang)}</small>
                    </div>
                  </div>
                  <span className="track-connector is-done coral" />
                  <div className="track-step is-current tone-coral">
                    <span className="track-step-icon">
                      <CircleX size={19} />
                    </span>
                    <div>
                      <strong>{t('trackStatusCancelled')}</strong>
                      <small>
                        {historyFor('CANCELLED')
                          ? formatDateTime(historyFor('CANCELLED')!.at, lang)
                          : t('trackStatusCancelled')}
                      </small>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="track-steps">
                  {FLOW.map((status, index) => {
                    const stepMeta = STATUS_META[status];
                    const StepIcon = stepMeta.icon;
                    const event = historyFor(status);
                    const reached = index <= currentIndex;
                    const isCurrent = index === currentIndex && order.status !== 'DELIVERED';
                    return (
                      <div className="track-step-wrap" key={status}>
                        {index > 0 && <span className={cn('track-connector', index <= currentIndex && 'is-done')} />}
                        <div
                          className={cn(
                            'track-step',
                            reached && 'is-done',
                            isCurrent && 'is-current',
                            `tone-${stepMeta.tone}`
                          )}
                        >
                          <span className="track-step-icon">
                            {reached && !isCurrent ? <Check size={19} /> : <StepIcon size={19} />}
                          </span>
                          <div>
                            <strong>{t(stepMeta.labelKey)}</strong>
                            <small>
                              {event
                                ? formatDateTime(event.at, lang)
                                : reached
                                  ? pick('In progress', 'قيد التنفيذ')
                                  : pick('Pending', 'قادم')}
                            </small>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <div className="track-content-grid">
              <div className="track-main-col">
                <section className="panel track-panel">
                  <div className="panel-heading simple">
                    <span className="step-icon tone-cobalt">
                      <Package size={19} />
                    </span>
                    <div>
                      <h2>{t('trackOrderItems')}</h2>
                      <p>{t('cartItems', { count: order.items.reduce((sum, item) => sum + item.quantity, 0) })}</p>
                    </div>
                  </div>
                  <div className="track-items">
                    {order.items.map((item) => (
                      <div className="track-item" key={item.id}>
                        <div className="track-item-image">
                          <SmartImage src={item.imageUrl} alt={pick(item.productNameEn, item.productNameAr)} />
                        </div>
                        <div className="track-item-copy">
                          <strong>{pick(item.productNameEn, item.productNameAr)}</strong>
                          <span>
                            {pick(item.variantLabelEn, item.variantLabelAr)} · <bdi>{item.sku}</bdi>
                          </span>
                          <small>
                            {t('trackQty', { count: item.quantity })} × {formatMoney(item.unitPrice)}
                          </small>
                        </div>
                        <strong className="tabular">{formatMoney(item.lineTotal)}</strong>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="panel track-panel">
                  <div className="panel-heading simple">
                    <span className="step-icon tone-violet">
                      <Clock3 size={19} />
                    </span>
                    <div>
                      <h2>{t('trackTimeline')}</h2>
                      <p>{t('trackLiveNote')}</p>
                    </div>
                  </div>
                  <ol className="history-list">
                    {history.map((event, index) => {
                      const eventMeta = STATUS_META[event.status] ?? STATUS_META.NEW;
                      return (
                        <li key={`${event.status}-${event.at}-${index}`}>
                          <span className={`history-dot tone-${eventMeta.tone}`}>
                            <Check size={12} />
                          </span>
                          <div className="history-copy">
                            <div>
                              <strong>{t(eventMeta.labelKey)}</strong>
                              <time>{formatDateTime(event.at, lang)}</time>
                            </div>
                            {event.note && <p>{event.note}</p>}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              </div>

              <aside className="track-side-col">
                <section className="panel track-panel">
                  <h2 className="side-title">{t('trackShippingTo')}</h2>
                  <div className="address-block">
                    <strong>{order.customerName}</strong>
                    <span>
                      <MapPin size={15} /> {order.addressLine}
                    </span>
                    <span>
                      {order.zone?.cityEn
                        ? pick(`${order.zone.cityEn}${order.zone.regionEn ? `, ${order.zone.regionEn}` : ''}`, `${order.zone.cityAr ?? order.city}${order.zone.regionAr ? `، ${order.zone.regionAr}` : ''}`)
                        : order.city}
                    </span>
                    <span>
                      <Phone size={15} /> <bdi dir="ltr">{order.customerPhone}</bdi>
                    </span>
                    <span>
                      <Mail size={15} /> {order.customerEmail}
                    </span>
                  </div>
                  {order.status !== 'CANCELLED' && (
                    <div className="eta-box">
                      <Truck size={17} />
                      <div>
                        <small>{t('trackEstimate')}</small>
                        <strong>{etaText}</strong>
                      </div>
                    </div>
                  )}
                </section>

                <section className="panel track-panel">
                  <h2 className="side-title">{t('trackPayment')}</h2>
                  <div className="payment-summary-row">
                    <span className="step-icon tone-emerald">
                      <CreditCard size={18} />
                    </span>
                    <div>
                      <strong>
                        {order.paymentMethod === 'COD'
                          ? t('checkoutCod')
                          : order.paymentMethod === 'BANK_TRANSFER'
                            ? t('checkoutBankTransfer')
                            : t('checkoutInstapay')}
                      </strong>
                      {order.paymentReference && (
                        <small>
                          {t('trackRefLabel')}: <bdi>{order.paymentReference}</bdi>
                        </small>
                      )}
                    </div>
                  </div>

                  <div className="summary-totals track-totals">
                    <div>
                      <span>{t('trackSubtotal')}</span>
                      <span className="tabular">{formatMoney(order.subtotal)}</span>
                    </div>
                    {order.discountAmount > 0 && (
                      <div className="discount-row">
                        <span>
                          {t('trackDiscount')} {order.couponCode ? `· ${order.couponCode}` : ''}
                        </span>
                        <span className="tabular">−{formatMoney(order.discountAmount)}</span>
                      </div>
                    )}
                    <div>
                      <span>{t('trackShipping')}</span>
                      <span className="tabular">
                        {order.shippingFee === 0 ? (
                          <b className="text-emerald">{t('checkoutFree')}</b>
                        ) : (
                          formatMoney(order.shippingFee)
                        )}
                      </span>
                    </div>
                    <div className="total-row">
                      <span>{t('trackTotal')}</span>
                      <strong className="tabular">{formatMoney(order.total)}</strong>
                    </div>
                  </div>
                  <div className="secure-inline">
                    <ShieldCheck size={15} /> {t('checkoutSecure')}
                  </div>
                </section>

                <section className="panel track-help">
                  <RotateCcw size={20} />
                  <div>
                    <strong>{t('trackNeedHelp')}</strong>
                    <a href="mailto:care@helidata.tech">care@helidata.tech</a>
                  </div>
                </section>

                <Link to="/shop" className="btn btn-glass btn-block">
                  {t('cartContinue')}
                  <ArrowRight size={16} className="flip-rtl" />
                </Link>
              </aside>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
