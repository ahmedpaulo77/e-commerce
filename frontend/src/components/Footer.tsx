import { Link } from 'react-router-dom';
import { ArrowUpRight, Mail, MapPin, ShieldCheck } from 'lucide-react';
import { useLang, type TranslationKey } from '../i18n';
import { Logo } from './Logo';

const shopLinks: Array<{ labelKey: TranslationKey; to: string }> = [
  { labelKey: 'navShop', to: '/shop' },
  { labelKey: 'homeCategoryEyebrow', to: '/shop' },
];

export function Footer() {
  const { t, pick } = useLang();
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <Logo showTagline={false} />
          <p>{t('homeFooterAbout')}</p>
          <div className="footer-trust">
            <span>
              <ShieldCheck size={15} /> {t('homeHeroChipGenuine')}
            </span>
          </div>
        </div>

        <div className="footer-col">
          <h4>{t('homeFooterShop')}</h4>
          <Link to="/shop">{t('navShop')}</Link>
          <Link to="/shop?category=audio-headphones">{pick('Audio & Headphones', 'الصوت والسماعات')}</Link>
          <Link to="/shop?category=smartwatches">{pick('Smartwatches', 'الساعات الذكية')}</Link>
          <Link to="/shop?category=chargers-power-banks">{pick('Chargers & Power Banks', 'الشواحن وبطاريات الطاقة')}</Link>
          <Link to="/shop?category=smart-home">{pick('Smart Home', 'المنزل الذكي')}</Link>
        </div>

        <div className="footer-col">
          <h4>{t('homeFooterSupport')}</h4>
          <Link to="/track">{t('homeFooterTrack')}</Link>
          <Link to="/track">{t('homeFooterShipping')}</Link>
          <Link to="/track">{t('homeFooterReturns')}</Link>
          <Link to="/account">{t('navAccount')}</Link>
          <Link to="/admin">{t('navAdmin')}</Link>
        </div>

        <div className="footer-col footer-contact">
          <h4>{t('homeFooterContact')}</h4>
          <a href="mailto:care@helidata.tech">
            <Mail size={15} /> care@helidata.tech
          </a>
          <a href="tel:+20223456789">
            <ArrowUpRight size={15} /> +20 2 2345 6789
          </a>
          <span>
            <MapPin size={15} /> {pick('Cairo · Riyadh · Jeddah', 'القاهرة · الرياض · جدة')}
          </span>
          <p className="footer-hours">{pick('Support 7 days a week · 9am – 9pm', 'الدعم طوال أيام الأسبوع · 9 ص – 9 م')}</p>
        </div>
      </div>

      <div className="container footer-bottom">
        <span>{t('homeFooterRights', { year })}</span>
        <span>{t('homeFooterNote')}</span>
      </div>
    </footer>
  );
}
