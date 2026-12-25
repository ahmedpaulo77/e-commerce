import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Package,
  ShieldCheck,
  ShoppingBag,
  UserRound,
} from 'lucide-react';
import { api } from '../lib/api';
import type { Order } from '../types';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../i18n';
import { formatDate, formatMoney, initials } from '../lib/format';
import { cn } from '../lib/format';

const STATUS_TONE: Record<string, string> = {
  NEW: 'cobalt',
  PROCESSING: 'amber',
  SHIPPED: 'violet',
  DELIVERED: 'emerald',
  CANCELLED: 'coral',
};

export default function Account() {
  const { user, ready, logout, isAdmin } = useAuth();
  const { t, pick, lang } = useLang();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    api
      .get<{ items: Order[] }>('/orders/my')
      .then((res) => {
        if (active) setOrders(res.items);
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
  }, [user]);

  if (!ready) {
    return (
      <div className="container account-page">
        <div className="empty-panel tall">
          <span className="spinner-ring" />
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;

  const statusLabel = (status: string) => {
    switch (status) {
      case 'NEW':
        return t('trackStatusNew');
      case 'PROCESSING':
        return t('trackStatusProcessing');
      case 'SHIPPED':
        return t('trackStatusShipped');
      case 'DELIVERED':
        return t('trackStatusDelivered');
      case 'CANCELLED':
        return t('trackStatusCancelled');
      default:
        return status;
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="account-page">
      <section className="page-hero compact">
        <div className="container page-hero-inner">
          <div>
            <span className="eyebrow">{t('navAccount')}</span>
            <h1>{t('accountTitle')}</h1>
            <p>{t('accountSubtitle')}</p>
          </div>
        </div>
      </section>

      <div className="container account-grid">
        <aside className="account-profile-card panel">
          <div className="profile-head">
            <span className="profile-avatar">{initials(user.name)}</span>
            <div>
              <h2>{user.name}</h2>
              <span className="role-chip">{isAdmin ? t('accountRoleAdmin') : t('accountRoleCustomer')}</span>
            </div>
          </div>
          <div className="profile-facts">
            <div>
              <UserRound size={15} />
              <span>{user.email}</span>
            </div>
            {user.phone && (
              <div>
                <ShieldCheck size={15} />
                <span dir="ltr">{user.phone}</span>
              </div>
            )}
            <div>
              <CalendarDays size={15} />
              <span>{t('accountMemberSince', { date: formatDate(user.createdAt, lang, { month: 'long' }) })}</span>
            </div>
          </div>
          <div className="profile-actions">
            {isAdmin && (
              <Link to="/admin" className="btn btn-primary btn-block">
                <LayoutDashboard size={17} />
                {t('adminOverview')}
              </Link>
            )}
            <button type="button" className="btn btn-glass btn-block" onClick={() => void handleLogout()}>
              <LogOut size={16} className="flip-rtl" />
              {t('accountSignOut')}
            </button>
          </div>
          <Link to="/shop" className="text-link">
            {t('accountStartShopping')} <ArrowRight size={14} className="flip-rtl" />
          </Link>
        </aside>

        <section className="account-orders">
          <div className="account-orders-head">
            <h2>{t('accountOrders')}</h2>
            <span>{orders.length > 0 ? t('ordersCount', { count: orders.length }) : ''}</span>
          </div>

          {loading ? (
            <div className="account-order-skeletons">
              {Array.from({ length: 2 }).map((_, index) => (
                <div key={index} className="panel skeleton-order">
                  <span className="skeleton skeleton-line w-30" />
                  <span className="skeleton skeleton-line w-70" />
                  <span className="skeleton skeleton-line w-50" />
                </div>
              ))}
            </div>
          ) : failed ? (
            <div className="empty-panel">
              <h3>{t('errorGeneric')}</h3>
            </div>
          ) : orders.length === 0 ? (
            <div className="empty-panel tall">
              <span className="empty-orb">
                <ShoppingBag size={30} />
              </span>
              <h3>{t('accountNoOrders')}</h3>
              <p>{t('cartEmptyText')}</p>
              <Link to="/shop" className="btn btn-primary">
                {t('accountStartShopping')}
                <ArrowRight size={17} className="flip-rtl" />
              </Link>
            </div>
          ) : (
            <div className="account-order-list">
              {orders.map((order) => (
                <article key={order.id} className="panel account-order-card">
                  <div className="account-order-top">
                    <div>
                      <span className="eyebrow">{t('accountOrderDate', { date: formatDate(order.createdAt, lang) })}</span>
                      <h3>
                        <bdi>{order.orderNumber}</bdi>
                      </h3>
                    </div>
                    <span className={`status-badge tone-${STATUS_TONE[order.status] ?? 'cobalt'}`}>
                      {statusLabel(order.status)}
                    </span>
                  </div>
                  <div className="account-order-mid">
                    <div className="account-order-thumbs">
                      {order.items.slice(0, 3).map((item) => (
                        <span key={item.id} title={pick(item.productNameEn, item.productNameAr)}>
                          <Package size={17} />
                        </span>
                      ))}
                    </div>
                    <span>{t('cartItems', { count: order.items.reduce((sum, item) => sum + item.quantity, 0) })}</span>
                    <strong className="tabular">{formatMoney(order.total)}</strong>
                  </div>
                  <Link to={`/track?order=${encodeURIComponent(order.orderNumber)}`} className="btn btn-soft btn-sm">
                    {t('accountViewTracking')}
                    <ArrowRight size={15} className="flip-rtl" />
                  </Link>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
