import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Boxes,
  FlaskConical,
  Globe2,
  Loader2,
  LockKeyhole,
  Mail,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
} from 'lucide-react';
import { ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../i18n';
import { useTheme } from '../context/ThemeContext';
import { Logo, LogoMark } from '../components/Logo';

export default function AdminLogin() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, ready, login, loginDemoAdmin } = useAuth();
  const { t, pick, toggleLang } = useLang();
  const { theme, toggleTheme } = useTheme();

  const [busy, setBusy] = useState<'demo' | 'form' | null>(null);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('admin@helidata.tech');
  const [password, setPassword] = useState('');

  const from = (location.state as { from?: string } | null)?.from || '/admin';

  if (ready && user?.role === 'ADMIN') {
    return <Navigate to={from} replace />;
  }

  const handleDemo = async () => {
    setError('');
    setBusy('demo');
    try {
      await loginDemoAdmin();
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('errorGeneric'));
    } finally {
      setBusy(null);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy('form');
    try {
      const logged = await login(email.trim(), password);
      if (logged.role !== 'ADMIN') {
        setError(pick('This account is a customer account, not a merchant admin.', 'هذا حساب عميل وليس مدير متجر.'));
        return;
      }
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('errorGeneric'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="admin-login-page">
      <div className="admin-login-grid-bg" aria-hidden="true" />
      <div className="admin-login-aurora aurora-one" aria-hidden="true" />
      <div className="admin-login-aurora aurora-two" aria-hidden="true" />

      <header className="admin-login-top">
        <Logo to="/" showTagline={false} />
        <div className="admin-login-tools">
          <button type="button" className="pill-btn" onClick={toggleLang}>
            <Globe2 size={16} /> {t('language')}
          </button>
          <button type="button" className="icon-btn ghost" onClick={toggleTheme} aria-label={t('themeToggle')}>
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <Link to="/" className="btn btn-glass btn-sm">
            <ArrowLeft size={15} className="flip-rtl" />
            {t('adminLoginBack')}
          </Link>
        </div>
      </header>

      <main className="admin-login-main">
        <section className="admin-login-hero">
          <span className="eyebrow-pill light">
            <Sparkles size={14} /> {pick('Merchant operations suite', 'منصة عمليات التاجر')}
          </span>
          <h1>
            {pick('Run the whole store from', 'أدر متجرك بالكامل من')}{' '}
            <span>{pick('one calm control center.', 'مركز تحكم واحد ومنظم.')}</span>
          </h1>
          <p>
            {pick(
              'Live profit, inventory health, anomaly diagnostics and every product, order and coupon — designed to keep you in control without the noise.',
              'أرباح مباشرة وصحة المخزون وتشخيص الحالات الشاذة وكل منتج وطلب وكوبون — لتبقى مسيطرًا بلا ضجيج.'
            )}
          </p>

          <div className="admin-login-preview">
            <div className="preview-main">
              <span className="preview-eyebrow">
                <BarChart3 size={14} /> {pick('Net profit · last 30 days', 'صافي الربح · آخر 30 يومًا')}
              </span>
              <strong>$41,637</strong>
              <span className="preview-delta">
                <TrendingUp size={14} /> +9.0% {pick('vs previous period', 'عن الفترة السابقة')}
              </span>
              <div className="preview-bars" aria-hidden="true">
                {[36, 48, 42, 58, 52, 70, 64, 82, 74, 92, 86, 100].map((value, index) => (
                  <span key={index} style={{ height: `${value}%` }} />
                ))}
              </div>
            </div>
            <div className="preview-ring-wrap">
              <div className="preview-ring" aria-hidden="true" />
              <div className="preview-ring-center">
                <small>{pick('Category mix', 'توزيع الفئات')}</small>
                <strong>5</strong>
              </div>
              <span className="preview-chip chip-one">
                <Boxes size={14} /> {pick('Low stock', 'مخزون منخفض')}: 14
              </span>
              <span className="preview-chip chip-two">
                <TrendingUp size={14} /> {pick('Conversion', 'التحويل')}: 3.08%
              </span>
            </div>
          </div>

          <div className="admin-login-points">
            <span>
              <ShieldCheck size={16} /> {pick('JWT + refresh sessions with admin RBAC', 'جلسات JWT مع صلاحيات المدير')}
            </span>
            <span>
              <FlaskConical size={16} /> {pick('One-click demo access, destructive deletes guarded', 'دخول تجريبي بنقرة، والحذف النهائي محمي')}
            </span>
          </div>
        </section>

        <section className="admin-login-card panel">
          <div className="admin-login-card-head">
            <LogoMark size={46} />
            <div>
              <span className="eyebrow">{t('adminControl')}</span>
              <h2>{t('adminLoginTitle')}</h2>
              <p>{t('adminLoginSubtitle')}</p>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-lg btn-block demo-admin-btn"
            onClick={() => void handleDemo()}
            disabled={busy !== null}
          >
            {busy === 'demo' ? <Loader2 size={19} className="spin" /> : <Sparkles size={19} />}
            {busy === 'demo' ? t('adminLoginWorking') : t('adminLoginDemo')}
            {busy !== 'demo' && <ArrowRight size={19} className="flip-rtl" />}
          </button>
          <p className="admin-demo-note">{t('adminLoginDemoNote')}</p>

          <div className="auth-divider">
            <span>{t('loginOr')}</span>
          </div>

          <form className="admin-login-form" onSubmit={handleSubmit}>
            <label className="field">
              <span className="field-label">
                <Mail size={14} /> {t('loginEmail')}
              </span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
                required
              />
            </label>
            <label className="field">
              <span className="field-label">
                <LockKeyhole size={14} /> {t('loginPassword')}
              </span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                placeholder="••••••••"
                required
              />
            </label>
            {error && (
              <div className="form-alert error" role="alert">
                {error}
              </div>
            )}
            <button type="submit" className="btn btn-glass btn-block" disabled={busy !== null}>
              {busy === 'form' ? <Loader2 size={17} className="spin" /> : <LockKeyhole size={16} />}
              {busy === 'form' ? t('loginSigningIn') : t('loginSignIn')}
            </button>
            <p className="auth-demo-note centered">{t('adminLoginCredentials')}</p>
          </form>

          <div className="admin-login-safe">
            <ShieldCheck size={17} />
            <span>{t('adminLoginNote')}</span>
          </div>

          <Link to="/" className="auth-admin-link">
            <ArrowLeft size={15} className="flip-rtl" />
            {t('adminLoginBack')}
          </Link>
        </section>
      </main>
    </div>
  );
}
