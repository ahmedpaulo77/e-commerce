import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Eye,
  EyeOff,
  LayoutDashboard,
  Loader2,
  LockKeyhole,
  Mail,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  UserRound,
} from 'lucide-react';
import { ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../i18n';
import { cn } from '../lib/format';
import { LogoMark } from '../components/Logo';

type Mode = 'login' | 'register';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, ready, login, register, loginDemoCustomer } = useAuth();
  const { t, pick } = useLang();

  const [mode, setMode] = useState<Mode>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<'form' | 'demo' | null>(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });

  const from = (location.state as { from?: string } | null)?.from || '/account';

  useEffect(() => {
    setError('');
  }, [mode]);

  if (ready && user) {
    return <Navigate to={from} replace />;
  }

  const update = (key: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError('');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy('form');
    try {
      if (mode === 'login') {
        await login(form.email.trim(), form.password);
      } else {
        await register({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          phone: form.phone.trim() || undefined,
        });
      }
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('errorGeneric'));
    } finally {
      setBusy(null);
    }
  };

  const handleDemo = async () => {
    setError('');
    setBusy('demo');
    try {
      await loginDemoCustomer();
      navigate('/account', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('errorGeneric'));
    } finally {
      setBusy(null);
    }
  };

  const perks = [
    { icon: Truck, text: pick('Track every order from packing to your door', 'تتبع كل طلب من التغليف حتى بابك') },
    { icon: ShieldCheck, text: pick('Warranty claims handled in one place', 'طلبات الضمان في مكان واحد') },
    { icon: Sparkles, text: pick('10% welcome offer on your first order', 'خصم ترحيبي 10% على طلبك الأول') },
  ];

  return (
    <div className="auth-page">
      <div className="container auth-grid">
        <div className="auth-card panel">
          <div className="auth-card-head">
            <LogoMark size={46} />
            <div>
              <span className="eyebrow">{pick('HeliData account', 'حساب هلي داتا')}</span>
              <h1>{mode === 'login' ? t('loginTitle') : t('registerTitle')}</h1>
              <p>{mode === 'login' ? t('loginSubtitle') : t('registerSubtitle')}</p>
            </div>
          </div>

          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={cn(mode === 'login' && 'is-active')}
              onClick={() => setMode('login')}
            >
              {t('loginSignIn')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={cn(mode === 'register' && 'is-active')}
              onClick={() => setMode('register')}
            >
              {t('loginCreate')}
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <label className="field">
                <span className="field-label">
                  <UserRound size={14} /> {t('loginName')}
                </span>
                <input
                  type="text"
                  autoComplete="name"
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(event) => update('name', event.target.value)}
                  placeholder={pick('e.g. Omar Hassan', 'مثال: عمر حسن')}
                />
              </label>
            )}

            <label className="field">
              <span className="field-label">
                <Mail size={14} /> {t('loginEmail')}
              </span>
              <input
                type="email"
                autoComplete="email"
                required
                value={form.email}
                onChange={(event) => update('email', event.target.value)}
                placeholder="you@example.com"
              />
            </label>

            {mode === 'register' && (
              <label className="field">
                <span className="field-label">
                  <Phone size={14} /> {t('loginPhone')} <em>({t('optional')})</em>
                </span>
                <input
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(event) => update('phone', event.target.value)}
                  placeholder="+20 100 555 0184"
                />
              </label>
            )}

            <label className="field">
              <span className="field-label">
                <LockKeyhole size={14} /> {t('loginPassword')}
              </span>
              <div className="password-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(event) => update('password', event.target.value)}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? pick('Hide password', 'إخفاء كلمة المرور') : pick('Show password', 'إظهار كلمة المرور')}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>

            {error && (
              <div className="form-alert error" role="alert">
                {error}
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy !== null}>
              {busy === 'form' ? <Loader2 size={18} className="spin" /> : <ShoppingBag size={18} />}
              {busy === 'form'
                ? mode === 'login'
                  ? t('loginSigningIn')
                  : t('loginCreating')
                : mode === 'login'
                  ? t('loginSignIn')
                  : t('loginCreate')}
              {busy !== 'form' && <ArrowRight size={18} className="flip-rtl" />}
            </button>
          </form>

          <div className="auth-divider">
            <span>{t('loginOr')}</span>
          </div>

          <button type="button" className="btn btn-glass btn-block" onClick={() => void handleDemo()} disabled={busy !== null}>
            {busy === 'demo' ? <Loader2 size={17} className="spin" /> : <Sparkles size={17} />}
            {t('loginDemoCustomer')}
          </button>
          <p className="auth-demo-note">{t('loginDemoNote')}</p>

          <div className="auth-switch">
            <span>{mode === 'login' ? t('loginNoAccount') : t('loginHaveAccount')}</span>
            <button type="button" className="text-btn" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? t('loginCreate') : t('loginSignIn')}
            </button>
          </div>

          <Link to="/admin/login" className="auth-admin-link">
            <LayoutDashboard size={16} />
            {t('loginAdminLink')}
            <ArrowRight size={15} className="flip-rtl" />
          </Link>
        </div>

        <aside className="auth-side">
          <div className="auth-side-orb orb-one" aria-hidden="true" />
          <div className="auth-side-orb orb-two" aria-hidden="true" />
          <span className="eyebrow light">{pick('One account, smoother tech', 'حساب واحد، تقنية أسهل')}</span>
          <h2>{pick('Your gear, orders and support — all in one calm place.', 'أجهزتك وطلباتك ودعمك — في مكان واحد منظم.')}</h2>
          <div className="auth-perks">
            {perks.map((perk) => {
              const Icon = perk.icon;
              return (
                <div key={perk.text} className="auth-perk">
                  <span>
                    <Icon size={19} />
                  </span>
                  <p>{perk.text}</p>
                </div>
              );
            })}
          </div>
          <div className="auth-side-footer">
            <BadgeCheck size={18} />
            <span>{pick('Trusted by 12,000+ customers across Egypt and Saudi Arabia', 'موثوق من أكثر من 12,000 عميل في مصر والسعودية')}</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
