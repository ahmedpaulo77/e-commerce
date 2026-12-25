import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleX,
  Clock3,
  CreditCard,
  Landmark,
  Loader2,
  Mail,
  MapPin,
  Package,
  Phone,
  ReceiptText,
  RefreshCcw,
  Search,
  Smartphone,
  Truck,
  X,
} from 'lucide-react';
import { ApiError, api } from '../lib/api';
import type { Order, OrderStatus } from '../types';
import { useLang, type TranslationKey } from '../i18n';
import { useToast } from '../context/ToastContext';
import { Modal } from '../components/Modal';
import { SmartImage } from '../components/SmartImage';
import { cn, formatDate, formatDateTime, formatMoney } from '../lib/format';

interface OrdersResponse {
  items: Order[];
  total: number;
  page: number;
  limit: number;
  pages: number;
  statuses: OrderStatus[];
}

const STATUS_ORDER: OrderStatus[] = ['NEW', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
const STATUS_META: Record<OrderStatus, { labelKey: TranslationKey; tone: string; icon: typeof Package }> = {
  NEW: { labelKey: 'trackStatusNew', tone: 'cobalt', icon: ReceiptText },
  PROCESSING: { labelKey: 'trackStatusProcessing', tone: 'amber', icon: Package },
  SHIPPED: { labelKey: 'trackStatusShipped', tone: 'violet', icon: Truck },
  DELIVERED: { labelKey: 'trackStatusDelivered', tone: 'emerald', icon: CheckCircle2 },
  CANCELLED: { labelKey: 'trackStatusCancelled', tone: 'coral', icon: CircleX },
};

const FILTERS: Array<{ value: string; labelKey: TranslationKey }> = [
  { value: '', labelKey: 'ordersAll' },
  { value: 'NEW', labelKey: 'trackStatusNew' },
  { value: 'PROCESSING', labelKey: 'trackStatusProcessing' },
  { value: 'SHIPPED', labelKey: 'trackStatusShipped' },
  { value: 'DELIVERED', labelKey: 'trackStatusDelivered' },
  { value: 'CANCELLED', labelKey: 'trackStatusCancelled' },
];

export default function AdminOrders() {
  const { t, pick, lang } = useLang();
  const toast = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [selected, setSelected] = useState<Order | null>(null);
  const [nextStatus, setNextStatus] = useState<OrderStatus>('NEW');
  const [note, setNote] = useState('');
  const [updating, setUpdating] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [updateError, setUpdateError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    const query = new URLSearchParams();
    query.set('page', String(page));
    query.set('limit', '20');
    if (statusFilter) query.set('status', statusFilter);
    if (debouncedSearch.trim()) query.set('search', debouncedSearch.trim());
    api
      .get<OrdersResponse>(`/admin/orders?${query.toString()}`)
      .then((res) => {
        if (!active) return;
        setOrders(res.items);
        setTotal(res.total);
        setPages(res.pages);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, statusFilter, debouncedSearch, reloadToken]);

  useEffect(() => {
    if (!selected) return;
    setNextStatus(selected.status);
    setNote('');
    setUpdateError('');
  }, [selected?.id, selected?.status]);

  const openOrder = async (order: Order) => {
    setSelected(order);
    setDetailLoading(true);
    try {
      const res = await api.get<{ order: Order }>(`/admin/orders/${order.id}`);
      setSelected(res.order);
    } catch {
      // The list snapshot already contains everything needed to manage the order.
    } finally {
      setDetailLoading(false);
    }
  };

  const refresh = () => setReloadToken((token) => token + 1);

  const handleUpdateStatus = async () => {
    if (!selected) return;
    setUpdateError('');
    setUpdating(true);
    try {
      const res = await api.patch<{ order: Order }>(`/admin/orders/${selected.id}/status`, {
        status: nextStatus,
        note: note.trim() || null,
      });
      setSelected(res.order);
      setOrders((prev) => prev.map((order) => (order.id === res.order.id ? { ...order, ...res.order } : order)));
      toast.success(t('orderUpdated'));
      refresh();
    } catch (error) {
      setUpdateError(error instanceof ApiError ? error.message : t('errorGeneric'));
    } finally {
      setUpdating(false);
    }
  };

  const activeFilterCount = (statusFilter ? 1 : 0) + (search.trim() ? 1 : 0);

  const paymentLabel = (method: string) =>
    method === 'COD' ? t('checkoutCod') : method === 'BANK_TRANSFER' ? t('checkoutBankTransfer') : t('checkoutInstapay');

  const paymentIcon = (method: string) => (method === 'COD' ? Banknote : method === 'BANK_TRANSFER' ? Landmark : Smartphone);

  const statusOptions = useMemo(() => STATUS_ORDER, []);

  return (
    <div className="admin-orders">
      <div className="admin-page-head">
        <div>
          <span className="eyebrow">{t('adminOrders')}</span>
          <h1>{t('ordersTitle')}</h1>
          <p>{t('ordersSubtitle')}</p>
        </div>
        <div className="admin-head-actions">
          <button type="button" className="btn btn-glass btn-sm" onClick={refresh}>
            <RefreshCcw size={15} className={loading ? 'spin' : undefined} /> {t('refresh')}
          </button>
        </div>
      </div>

      <div className="glass-card admin-table-card">
        <div className="orders-toolbar">
          <div className="order-filter-pills">
            {FILTERS.map((filter) => (
              <button
                key={filter.value || 'all'}
                type="button"
                className={cn('filter-pill', statusFilter === filter.value && 'is-active')}
                onClick={() => {
                  setStatusFilter(filter.value);
                  setPage(1);
                }}
              >
                {t(filter.labelKey)}
              </button>
            ))}
          </div>
          <div className="orders-toolbar-right">
            <label className="search-field">
              <Search size={17} />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('ordersSearch')}
                aria-label={t('ordersSearch')}
              />
              {search && (
                <button type="button" onClick={() => setSearch('')} aria-label={t('shopClearFilters')}>
                  <X size={15} />
                </button>
              )}
            </label>
            <span className="toolbar-count">{t('ordersCount', { count: total })}</span>
          </div>
        </div>

        {failed ? (
          <div className="empty-panel">
            <h3>{t('errorGeneric')}</h3>
            <button type="button" className="btn btn-primary" onClick={refresh}>
              {t('retry')}
            </button>
          </div>
        ) : loading ? (
          <div className="admin-table-skeleton">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="skeleton-row">
                <span className="skeleton skeleton-line w-20" />
                <span className="skeleton skeleton-line w-30" />
                <span className="skeleton skeleton-line w-15" />
                <span className="skeleton skeleton-line w-15" />
              </div>
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="empty-panel">
            <span className="empty-orb">
              <ReceiptText size={28} />
            </span>
            <h3>{t('ordersEmpty')}</h3>
            {activeFilterCount > 0 && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setStatusFilter('');
                  setSearch('');
                }}
              >
                {t('shopResetFilters')}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table orders-table">
                <thead>
                  <tr>
                    <th>{t('ordersColNumber')}</th>
                    <th>{t('ordersColCustomer')}</th>
                    <th>{t('ordersColDate')}</th>
                    <th className="num">{t('ordersColItems')}</th>
                    <th className="num">{t('ordersColTotal')}</th>
                    <th>{t('ordersColPayment')}</th>
                    <th>{t('ordersColStatus')}</th>
                    <th className="right">{t('ordersColAction')}</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => {
                    const meta = STATUS_META[order.status];
                    const PayIcon = paymentIcon(order.paymentMethod);
                    return (
                      <tr key={order.id} className="clickable-row" onClick={() => void openOrder(order)}>
                        <td>
                          <strong className="order-number">
                            <bdi>{order.orderNumber}</bdi>
                          </strong>
                        </td>
                        <td>
                          <div className="table-product">
                            <strong>{order.customerName}</strong>
                            <small>{order.customerEmail}</small>
                          </div>
                        </td>
                        <td className="date-cell">{formatDate(order.createdAt, lang, { hour: '2-digit', minute: '2-digit' })}</td>
                        <td className="num tabular">{order.itemCount ?? order.items.reduce((sum, item) => sum + item.quantity, 0)}</td>
                        <td className="num tabular">
                          <strong>{formatMoney(order.total)}</strong>
                        </td>
                        <td>
                          <span className="pay-method-cell">
                            <PayIcon size={14} /> {paymentLabel(order.paymentMethod)}
                          </span>
                        </td>
                        <td>
                          <span className={`status-badge tone-${meta.tone}`}>{t(meta.labelKey)}</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-soft btn-xs"
                            onClick={(event) => {
                              event.stopPropagation();
                              void openOrder(order);
                            }}
                          >
                            {t('ordersView')} <ArrowRight size={13} className="flip-rtl" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pages > 1 && (
              <div className="table-pagination">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                >
                  <ChevronLeft size={15} className="flip-rtl" /> {t('back')}
                </button>
                <span>
                  {page} / {pages}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={page >= pages}
                  onClick={() => setPage((value) => Math.min(pages, value + 1))}
                >
                  <ChevronRight size={15} className="flip-rtl" />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <Modal
        open={Boolean(selected)}
        title={selected ? selected.orderNumber : t('ordersTitle')}
        subtitle={t('orderDrawerSubtitle')}
        onClose={() => setSelected(null)}
        size="drawer"
      >
        {selected && (
          <div className="order-drawer">
            {detailLoading && (
              <div className="drawer-loading">
                <Loader2 size={16} className="spin" /> {t('loading')}
              </div>
            )}

            <section className="order-update-panel">
              <div className="order-update-head">
                <div>
                  <span className="eyebrow">{t('orderUpdateTitle')}</span>
                  <div className="order-update-current">
                    <span className={`status-badge tone-${STATUS_META[selected.status].tone}`}>
                      {t(STATUS_META[selected.status].labelKey)}
                    </span>
                    <ArrowRight size={16} className="flip-rtl" />
                    <span className={`status-badge ghost tone-${STATUS_META[nextStatus].tone}`}>
                      {t(STATUS_META[nextStatus].labelKey)}
                    </span>
                  </div>
                </div>
                <button type="button" className="icon-btn ghost" onClick={() => setSelected(null)} aria-label={t('orderClose')}>
                  <X size={18} />
                </button>
              </div>
              <div className="form-grid two">
                <label className="field">
                  <span className="field-label">{t('orderSelectStatus')}</span>
                  <select value={nextStatus} onChange={(event) => setNextStatus(event.target.value as OrderStatus)}>
                    {statusOptions.map((status) => (
                      <option key={status} value={status}>
                        {t(STATUS_META[status].labelKey)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">{t('orderStatusNote')}</span>
                  <input type="text" value={note} onChange={(event) => setNote(event.target.value)} placeholder={t('orderStatusNotePlaceholder')} />
                </label>
              </div>
              {nextStatus === 'CANCELLED' && selected.status !== 'CANCELLED' && (
                <p className="status-tip amber">
                  <RefreshCcw size={14} /> {t('orderStatusTip')}
                </p>
              )}
              {updateError && (
                <div className="form-alert error" role="alert">
                  {updateError}
                </div>
              )}
              <button
                type="button"
                className="btn btn-primary btn-block"
                disabled={updating || nextStatus === selected.status}
                onClick={() => void handleUpdateStatus()}
              >
                {updating ? <Loader2 size={16} className="spin" /> : <Check size={16} />}
                {updating ? t('orderUpdating') : t('orderUpdateBtn')}
              </button>
            </section>

            <section className="drawer-section">
              <h3>{t('orderCustomer')}</h3>
              <div className="drawer-info-grid">
                <div>
                  <span className="drawer-info-label">{t('orderContact')}</span>
                  <strong>{selected.customerName}</strong>
                  <a href={`mailto:${selected.customerEmail}`}>
                    <Mail size={14} /> {selected.customerEmail}
                  </a>
                  <a href={`tel:${selected.customerPhone}`} dir="ltr">
                    <Phone size={14} /> {selected.customerPhone}
                  </a>
                </div>
                <div>
                  <span className="drawer-info-label">{t('orderDelivery')}</span>
                  <p>{selected.addressLine}</p>
                  <p>
                    <MapPin size={14} />{' '}
                    {selected.zone?.cityEn
                      ? pick(selected.zone.cityEn, selected.zone.cityAr ?? selected.city)
                      : selected.city}
                    {selected.zone?.etaDays ? ` · ${selected.zone.etaDays}` : ''}
                  </p>
                </div>
              </div>
            </section>

            <section className="drawer-section">
              <h3>{t('orderItems')}</h3>
              <div className="drawer-items">
                {selected.items.map((item) => (
                  <div key={item.id} className="drawer-item">
                    <span className="drawer-item-image">
                      <SmartImage src={item.imageUrl} alt={pick(item.productNameEn, item.productNameAr)} />
                    </span>
                    <div className="drawer-item-copy">
                      <strong>{pick(item.productNameEn, item.productNameAr)}</strong>
                      <small>
                        {pick(item.variantLabelEn, item.variantLabelAr)} · <bdi>{item.sku}</bdi>
                      </small>
                      <span>
                        {item.quantity} × {formatMoney(item.unitPrice)}
                      </span>
                    </div>
                    <strong className="tabular">{formatMoney(item.lineTotal)}</strong>
                  </div>
                ))}
              </div>
              <div className="summary-totals drawer-totals">
                <div>
                  <span>{t('trackSubtotal')}</span>
                  <span className="tabular">{formatMoney(selected.subtotal)}</span>
                </div>
                {selected.discountAmount > 0 && (
                  <div className="discount-row">
                    <span>
                      {t('trackDiscount')} {selected.couponCode ? `· ${selected.couponCode}` : ''}
                    </span>
                    <span className="tabular">−{formatMoney(selected.discountAmount)}</span>
                  </div>
                )}
                <div>
                  <span>{t('trackShipping')}</span>
                  <span className="tabular">{selected.shippingFee === 0 ? t('checkoutFree') : formatMoney(selected.shippingFee)}</span>
                </div>
                <div className="total-row">
                  <span>{t('trackTotal')}</span>
                  <strong className="tabular">{formatMoney(selected.total)}</strong>
                </div>
              </div>
            </section>

            <section className="drawer-section">
              <h3>{t('orderPayment')}</h3>
              <div className="drawer-payment">
                {(() => {
                  const Icon = paymentIcon(selected.paymentMethod);
                  return (
                    <span className="step-icon tone-cobalt">
                      <Icon size={18} />
                    </span>
                  );
                })()}
                <div>
                  <strong>{paymentLabel(selected.paymentMethod)}</strong>
                  {selected.paymentReference ? (
                    <small>
                      {t('orderReference')}: <bdi>{selected.paymentReference}</bdi>
                    </small>
                  ) : (
                    <small>{pick('No transfer reference needed', 'لا يلزم مرجع تحويل')}</small>
                  )}
                </div>
              </div>
              {selected.notes && (
                <div className="drawer-notes">
                  <span>{t('orderNotes')}</span>
                  <p>{selected.notes}</p>
                </div>
              )}
            </section>

            <section className="drawer-section">
              <h3>{t('orderTimeline')}</h3>
              <ol className="history-list compact">
                {[...selected.statusHistory]
                  .sort((a, b) => +new Date(b.at) - +new Date(a.at))
                  .map((event, index) => {
                    const meta = STATUS_META[event.status] ?? STATUS_META.NEW;
                    return (
                      <li key={`${event.status}-${event.at}-${index}`}>
                        <span className={`history-dot tone-${meta.tone}`}>
                          <Check size={12} />
                        </span>
                        <div className="history-copy">
                          <div>
                            <strong>{t(meta.labelKey)}</strong>
                            <time>{formatDateTime(event.at, lang)}</time>
                          </div>
                          {event.note && <p>{event.note}</p>}
                          {event.actor && <small className="history-actor">{event.actor}</small>}
                        </div>
                      </li>
                    );
                  })}
              </ol>
            </section>
          </div>
        )}
      </Modal>
    </div>
  );
}
