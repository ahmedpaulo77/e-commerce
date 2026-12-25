import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Globe2,
  LayoutDashboard,
  Menu,
  Moon,
  ShoppingBag,
  Sparkles,
  Sun,
  UserRound,
  X,
} from 'lucide-react';
import { useLang } from '../i18n';
import { useTheme } from '../context/ThemeContext';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/format';
import { Logo } from './Logo';

export function Header() {
  const { t, toggleLang } = useLang();
  const { theme, toggleTheme } = useTheme();
  const { count, openCart } = useCart();
  const { user } = useAuth();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const navClass = ({ isActive }: { isActive: boolean }) => cn('nav-link', isActive && 'is-active');

  return (
    <header className={cn('site-header', scrolled && 'is-scrolled')}>
      <div className="announcement">
        <div className="container announcement-inner">
          <Sparkles size={14} />
          <span>{t('announcement')}</span>
        </div>
      </div>

      <div className="header-bar">
        <div className="container header-inner">
          <Logo />

          <nav className="desktop-nav" aria-label="Primary navigation">
            <NavLink to="/" end className={navClass}>
              {t('navHome')}
            </NavLink>
            <NavLink to="/shop" className={navClass}>
              {t('navShop')}
            </NavLink>
            <NavLink to="/track" className={navClass}>
              {t('navTrack')}
            </NavLink>
          </nav>

          <div className="header-actions">
            <Link to="/admin" className="header-admin-link" title={t('navAdmin')}>
              <LayoutDashboard size={16} />
              <span>{t('navAdmin')}</span>
            </Link>

            <button type="button" className="pill-btn lang-btn" onClick={toggleLang} aria-label={t('languageLabel')}>
              <Globe2 size={16} />
              <span>{t('language')}</span>
            </button>

            <button
              type="button"
              className="icon-btn ghost"
              onClick={toggleTheme}
              aria-label={t('themeToggle')}
              title={theme === 'light' ? t('themeDark') : t('themeLight')}
            >
              {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </button>

            <Link
              to={user ? '/account' : '/login'}
              className="icon-btn ghost account-btn"
              aria-label={user ? t('navAccount') : t('navSignIn')}
              title={user ? t('navAccount') : t('navSignIn')}
            >
              <UserRound size={18} />
            </Link>

            <button type="button" className="cart-trigger" onClick={openCart} aria-label={t('cart')}>
              <ShoppingBag size={18} />
              <span className="cart-trigger-label">{t('cart')}</span>
              {count > 0 && <span className="cart-count">{count > 99 ? '99+' : count}</span>}
            </button>

            <button
              type="button"
              className="icon-btn ghost mobile-menu-btn"
              onClick={() => setMobileOpen((value) => !value)}
              aria-label={mobileOpen ? t('close') : t('menu')}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="mobile-nav">
            <div className="container mobile-nav-inner">
              <NavLink to="/" end className={navClass}>
                {t('navHome')}
              </NavLink>
              <NavLink to="/shop" className={navClass}>
                {t('navShop')}
              </NavLink>
              <NavLink to="/track" className={navClass}>
                {t('navTrack')}
              </NavLink>
              <NavLink to={user ? '/account' : '/login'} className={navClass}>
                {user ? t('navAccount') : t('navSignIn')}
              </NavLink>
              <NavLink to="/admin" className={navClass}>
                {t('navAdmin')}
              </NavLink>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
