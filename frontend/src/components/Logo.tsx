import { Link } from 'react-router-dom';
import { useLang } from '../i18n';
import { cn } from '../lib/format';

interface LogoProps {
  compact?: boolean;
  className?: string;
  to?: string;
  showTagline?: boolean;
}

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <span className="logo-mark" style={{ width: size, height: size, borderRadius: size * 0.3 }}>
      <svg viewBox="0 0 44 44" width={size} height={size} aria-hidden="true">
        <defs>
          <linearGradient id="hd-logo-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="55%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
        </defs>
        <rect width="44" height="44" rx="13" fill="#162033" />
        <path d="M12 10.5h5.6v8.7h8.8v-8.7H32v23h-5.6V24.6h-8.8v8.9H12v-23Z" fill="url(#hd-logo-gradient)" />
        <circle cx="33.2" cy="12.2" r="3.1" fill="#F59E0B" />
        <path d="M12 39.2h20" stroke="rgba(255,255,255,.15)" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function Logo({ compact = false, className, to = '/', showTagline = true }: LogoProps) {
  const { pick, t } = useLang();
  return (
    <Link to={to} className={cn('logo', className)} aria-label={t('brandName')}>
      <LogoMark />
      {!compact && (
        <span className="logo-copy">
          <strong>
            {pick('HeliData', 'هلي داتا')}
            <em>Tech</em>
          </strong>
          {showTagline && <small>{t('brandTagline')}</small>}
        </span>
      )}
    </Link>
  );
}
