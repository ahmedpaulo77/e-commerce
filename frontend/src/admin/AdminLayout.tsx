import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  FlaskConical,
  Globe2,
  LayoutDashboard,
  LogOut,
  MapPinned,
  Moon,
  Package,
  ReceiptText,
  Sun,
  TicketPercent,
} from 'lucide-react';
import { api } from '../lib/api';
import type { AppConfig } from '../types';
import { useAuth } from '../context/AuthContext';
import { useLang, type TranslationKey } from '../i18n';
import { useTheme } from '../context/ThemeContext';
import { cn, initials } from '../lib/format';
import { LogoMark } from '../components/Logo';

const NAV_ITEMS: Array<{ to: string; labelKey: TranslationKey; icon: typeof LayoutDashboard; end?: boolean }> = [
  { to: '/admin', labelKey: 'adminOverview', icon: LayoutDashboard, end: true },
  { to: '/admin/products', labelKey: 'adminProducts', icon: Package },
  { to: '/admin/orders', labelKey: 'adminOrders', icon: ReceiptText },
  { to: '/admin/coupons', labelKey: 'adminCoupons', icon: TicketPercent },
  { to: '/admin/shipping', labelKey: 'adminShipping', icon: MapPinned },
];

export default function AdminLayout() {
  const { user, ready, logout } = useAuth();
  const { t, pick, toggleLang } = useLang();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [config, setConfig] = useState<AppConfig | null>(null);

  useEffect(() => {
    api
      .get<AppConfig>('/config')
      .then(setConfig)
      .catch(() => undefined);
  }, []);

  if (!ready) {
    return (
      <div className="admin-boot">
        <span className="spinner-ring" />
        <p>{t('loading')}</p>
      </div>
    );
  }

  if (!user || user.role !== 'ADMIN') {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }

  const currentItem =
    [...NAV_ITEMS].reverse().find((item) => (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to))) ??
    NAV_ITEMS[0];

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  return (
    <div className="admin-shell">
      <aside className="admin-rail" aria-label={t('adminControl')}>
        <Link to="/admin" className="admin-rail-logo" aria-label={t('adminControl')}>
          <LogoMark size={40} />
        </Link>

        <nav className="admin-rail-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => cn('admin-rail-link', isActive && 'is-active')}
                aria-label={t(item.labelKey)}
                data-tip={t(item.labelKey)}
              >
                <Icon size={20} />
              </NavLink>
            );
          })}
        </nav>

        <div className="admin-rail-foot">
          <Link to="/" className="admin-rail-link" data-tip={t('adminBackStore')} aria-label={t('adminBackStore')}>
            <ArrowUpRight size={20} className="flip-rtl" />
          </Link>
          <button
            type="button"
            className="admin-rail-link"
            onClick={toggleTheme}
            data-tip={theme === 'light' ? t('themeDark') : t('themeLight')}
            aria-label={t('themeToggle')}
          >
            {theme === 'light' ? <Moon size={19} /> : <Sun size={19} />}
          </button>
          <button
            type="button"
            className="admin-rail-link"
            onClick={toggleLang}
            data-tip={t('languageLabel')}
            aria-label={t('languageLabel')}
          >
            <Globe2 size={19} />
          </button>
          <button
            type="button"
            className="admin-rail-link danger"
            onClick={() => void handleLogout()}
            data-tip={t('adminLogout')}
            aria-label={t('adminLogout')}
          >
            <LogOut size={19} className="flip-rtl" />
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-topbar-brand">
            <LogoMark size={36} />
            <div>
              <strong>{t('adminControl')}</strong>
              <small>{t(currentItem.labelKey)}</small>
            </div>
          </div>

          <nav className="admin-capsule" aria-label={t('adminControl')}>
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => cn('admin-capsule-link', isActive && 'is-active')}
              >
                {t(item.labelKey)}
              </NavLink>
            ))}
          </nav>

          <div className="admin-topbar-tools">
            {config?.demoMode && (
              <span className="admin-demo-badge" title={t('adminDemoTip')}>
                <FlaskConical size={14} />
                <span>{t('adminDemo')}</span>
              </span>
            )}
            <button type="button" className="pill-btn admin-lang-btn" onClick={toggleLang} aria-label={t('languageLabel')}>
              <Globe2 size={15} />
              <span>{t('language')}</span>
            </button>
            <div className="admin-user-chip" title={t('adminSignedIn', { name: user.name })}>
              <span className="admin-avatar">{initials(user.name)}</span>
              <div>
                <strong>{user.name}</strong>
                <small>{t('accountRoleAdmin')}</small>
              </div>
            </div>
            <button
              type="button"
              className="icon-btn ghost admin-logout-btn"
              onClick={() => void handleLogout()}
              aria-label={t('adminLogout')}
              title={t('adminLogout')}
            >
              <LogOut size={18} className="flip-rtl" />
            </button>
          </div>
        </header>

        <main className="admin-content">
          <Outlet />
        </main>

        <footer className="admin-footer">
          <span>{t('dashFooter')}</span>
          <Link to="/" className="text-link">
            {t('adminBackStore')} <ArrowUpRight size={14} className="flip-rtl" />
          </Link>
        </footer>
      </div>
    </div>
  );
}
