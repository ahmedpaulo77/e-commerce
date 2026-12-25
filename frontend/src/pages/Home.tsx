import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  Copy,
  Headphones,
  HeartHandshake,
  Home as HomeIcon,
  Keyboard,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  Watch,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import type { Category, Product } from '../types';
import { useLang, type TranslationKey } from '../i18n';
import { SmartImage } from '../components/SmartImage';
import { ProductCard } from '../components/ProductCard';
import { useToast } from '../context/ToastContext';
import { formatMoney } from '../lib/format';

const categoryIcons: Record<string, typeof Headphones> = {
  headphones: Headphones,
  watch: Watch,
  zap: Zap,
  home: HomeIcon,
  keyboard: Keyboard,
};

const brands = ['HeliData Audio', 'VoltCore', 'HeliHome', 'HeliKey', 'Novatone', 'HeliData Wear'];

const trustItems: Array<{ icon: typeof ShieldCheck; title: TranslationKey; text: TranslationKey; tone: string }> = [
  { icon: ShieldCheck, title: 'homeTrustWarrantyTitle', text: 'homeTrustWarrantyText', tone: 'cobalt' },
  { icon: Truck, title: 'homeTrustShippingTitle', text: 'homeTrustShippingText', tone: 'emerald' },
  { icon: BadgeCheck, title: 'homeTrustGenuineTitle', text: 'homeTrustGenuineText', tone: 'amber' },
  { icon: HeartHandshake, title: 'homeTrustSupportTitle', text: 'homeTrustSupportText', tone: 'coral' },
];

export default function Home() {
  const { t, pick } = useLang();
  const toast = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [email, setEmail] = useState('');

  const load = () => {
    setLoading(true);
    setFailed(false);
    Promise.all([
      api.get<{ items: Category[] }>('/categories'),
      api.get<{ items: Product[] }>('/products?sort=best_selling&limit=8'),
    ])
      .then(([categoryRes, productRes]) => {
        setCategories(categoryRes.items);
        setProducts(productRes.items);
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const heroProduct =
    products.find((product) => product.slug === 'aeropulse-anc-headphones') ??
    products.find((product) => product.category.slug === 'audio-headphones') ??
    products[0];

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText('WELCOME10');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      toast.info('WELCOME10');
    }
  };

  const handleSubscribe = (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail('');
    toast.success(t('homeNewsletterDone'));
  };

  return (
    <div className="home-page">
      <section className="home-hero">
        <div className="hero-aurora hero-aurora-one" aria-hidden="true" />
        <div className="hero-aurora hero-aurora-two" aria-hidden="true" />
        <div className="hero-grid-pattern" aria-hidden="true" />

        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow-pill">
              <Sparkles size={14} />
              {t('homeHeroEyebrow')}
            </span>
            <h1>
              {t('homeHeroTitle1')}
              <br />
              <span className="hero-accent">{t('homeHeroTitle2')}</span>
            </h1>
            <p className="hero-lead">{t('homeHeroSubtitle')}</p>

            <div className="hero-cta-row">
              <Link to="/shop" className="btn btn-primary btn-lg">
                {t('homeHeroCtaShop')}
                <ArrowRight size={18} className="flip-rtl" />
              </Link>
              <Link to="/track" className="btn btn-glass btn-lg">
                {t('homeHeroCtaTrack')}
                <ArrowUpRight size={17} className="flip-rtl" />
              </Link>
            </div>

            <div className="hero-trust-row">
              <span>
                <ShieldCheck size={15} /> {t('homeHeroChipWarranty')}
              </span>
              <span>
                <Truck size={15} /> {t('homeHeroChipDelivery')}
              </span>
            </div>

            <div className="hero-stats">
              <div className="hero-avatars" aria-hidden="true">
                <span>LH</span>
                <span>OM</span>
                <span>SA</span>
                <span className="avatar-more">+</span>
              </div>
              <div>
                <strong>12k+</strong>
                <small>{t('homeHeroStatCustomers')}</small>
              </div>
              <div className="hero-stat-divider" />
              <div>
                <strong className="with-star">
                  4.8 <Star size={14} fill="currentColor" />
                </strong>
                <small>{t('homeHeroStatRating')}</small>
              </div>
              <div className="hero-stat-divider" />
              <div>
                <strong>5</strong>
                <small>{t('homeHeroStatCities')}</small>
              </div>
            </div>
          </div>

          <div className="hero-stage">
            <div className="hero-stage-card">
              <div className="hero-stage-rings" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              {heroProduct ? (
                <Link to={`/product/${heroProduct.slug}`} className="hero-product-visual" aria-label={pick(heroProduct.nameEn, heroProduct.nameAr)}>
                  <SmartImage
                    src={heroProduct.imageUrl}
                    alt={pick(heroProduct.nameEn, heroProduct.nameAr)}
                    loading="eager"
                  />
                </Link>
              ) : (
                <div className="hero-product-visual hero-product-skeleton" />
              )}

              <div className="float-chip float-chip-top">
                <span className="chip-dot amber" />
                <div>
                  <small>{t('homeHeroFloatLabel')}</small>
                  <strong>{pick('AeroPulse ANC', 'أيروبالس ANC')}</strong>
                </div>
              </div>

              <div className="float-chip float-chip-battery">
                <span className="battery-ring">42h</span>
                <div>
                  <small>{pick('Playtime', 'مدة التشغيل')}</small>
                  <strong>{pick('Adaptive ANC', 'عزل متكيف')}</strong>
                </div>
              </div>

              {heroProduct && (
                <Link to={`/product/${heroProduct.slug}`} className="hero-price-card">
                  <div>
                    <small>{pick(heroProduct.brand, heroProduct.brand)}</small>
                    <strong>{pick(heroProduct.nameEn, heroProduct.nameAr)}</strong>
                    <div className="hero-price-line">
                      <span>{formatMoney(heroProduct.priceMin, { decimals: false })}</span>
                      {heroProduct.compareAtPrice && (
                        <del>{formatMoney(heroProduct.compareAtPrice, { decimals: false })}</del>
                      )}
                    </div>
                  </div>
                  <span className="hero-price-arrow">
                    <ArrowUpRight size={18} className="flip-rtl" />
                  </span>
                </Link>
              )}

              <div className="float-chip float-chip-delivery">
                <Truck size={17} />
                <div>
                  <strong>{t('homeHeroChipDelivery')}</strong>
                  <small>{pick('Cairo · Giza · Alexandria · KSA', 'القاهرة · الجيزة · الإسكندرية · السعودية')}</small>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="brand-strip">
        <div className="container brand-strip-inner">
          <span className="brand-strip-label">{pick('Trusted tech, in-house brands', 'تقنيات موثوقة بعلاماتنا الخاصة')}</span>
          <div className="brand-list">
            {brands.map((brand) => (
              <span key={brand}>{brand}</span>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="eyebrow">{t('homeCategoryEyebrow')}</span>
              <h2>{t('homeCategoryTitle')}</h2>
            </div>
            <p>{t('homeCategorySubtitle')}</p>
          </div>

          {failed && (
            <div className="inline-error">
              <span>{t('errorGeneric')}</span>
              <button type="button" className="btn btn-soft btn-sm" onClick={load}>
                {t('retry')}
              </button>
            </div>
          )}

          <div className="category-grid">
            {loading
              ? Array.from({ length: 5 }).map((_, index) => (
                  <div key={index} className={`category-card skeleton ${index === 0 ? 'category-card-featured' : ''}`} />
                ))
              : categories.map((category, index) => {
                  const Icon = categoryIcons[category.icon] ?? Sparkles;
                  return (
                    <Link
                      key={category.id}
                      to={`/shop?category=${category.slug}`}
                      className={`category-card ${index === 0 ? 'category-card-featured' : ''}`}
                    >
                      <SmartImage
                        src={category.imageUrl}
                        alt={pick(category.nameEn, category.nameAr)}
                        className="category-card-image"
                      />
                      <span className="category-icon">
                        <Icon size={19} />
                      </span>
                      <div className="category-card-copy">
                        <span className="category-count">
                          {t('homeCategoryProducts', { count: category._count?.products ?? 0 })}
                        </span>
                        <h3>{pick(category.nameEn, category.nameAr)}</h3>
                        <p>{pick(category.descriptionEn, category.descriptionAr)}</p>
                      </div>
                      <span className="category-arrow">
                        <ArrowUpRight size={18} className="flip-rtl" />
                      </span>
                    </Link>
                  );
                })}
          </div>
        </div>
      </section>

      <section className="section section-tight-top">
        <div className="container">
          <div className="section-heading section-heading-row">
            <div>
              <span className="eyebrow">{t('homeBestEyebrow')}</span>
              <h2>{t('homeBestTitle')}</h2>
              <p>{t('homeBestSubtitle')}</p>
            </div>
            <Link to="/shop?sort=best_selling" className="btn btn-glass">
              {t('viewAll')}
              <ArrowRight size={16} className="flip-rtl" />
            </Link>
          </div>

          <div className="product-grid">
            {loading
              ? Array.from({ length: 8 }).map((_, index) => (
                  <div key={index} className="product-card product-card-skeleton">
                    <div className="skeleton skeleton-media" />
                    <div className="skeleton-lines">
                      <span className="skeleton skeleton-line w-40" />
                      <span className="skeleton skeleton-line w-90" />
                      <span className="skeleton skeleton-line w-70" />
                      <span className="skeleton skeleton-line w-50" />
                    </div>
                  </div>
                ))
              : products.map((product, index) => (
                  <ProductCard key={product.id} product={product} index={index} />
                ))}
          </div>
        </div>
      </section>

      <section className="section section-tight-top">
        <div className="container">
          <div className="promo-banner">
            <div className="promo-orb promo-orb-one" aria-hidden="true" />
            <div className="promo-orb promo-orb-two" aria-hidden="true" />
            <div className="promo-copy">
              <span className="eyebrow light">{t('homePromoEyebrow')}</span>
              <h2>{t('homePromoTitle')}</h2>
              <p>{t('homePromoText')}</p>
              <Link to="/shop" className="btn btn-white btn-lg">
                {t('homePromoCta')}
                <ArrowRight size={18} className="flip-rtl" />
              </Link>
            </div>
            <div className="promo-ticket-wrap">
              <div className="promo-ticket">
                <span>{t('homePromoCodeLabel')}</span>
                <strong>WELCOME10</strong>
                <div className="ticket-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
                <button type="button" className="btn btn-ink btn-block" onClick={copyCode}>
                  {copied ? <Check size={17} /> : <Copy size={16} />}
                  {copied ? t('homePromoCopied') : t('homePromoCopy')}
                </button>
                <small>{pick('10% off orders over $50 · up to $25 off', 'خصم 10% للطلبات فوق 50 دولارًا · حتى 25 دولارًا')}</small>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section section-tight-top">
        <div className="container">
          <div className="trust-grid">
            {trustItems.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.title} className="trust-card">
                  <span className={`trust-icon tone-${item.tone}`}>
                    <Icon size={21} />
                  </span>
                  <h3>{t(item.title)}</h3>
                  <p>{t(item.text)}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section section-tight-top home-newsletter-section">
        <div className="container">
          <div className="newsletter-card">
            <div className="newsletter-copy">
              <span className="eyebrow">{t('homeNewsletterTitle')}</span>
              <h2>{t('homeNewsletterText')}</h2>
            </div>
            <form className="newsletter-form" onSubmit={handleSubscribe}>
              <input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={t('homeNewsletterPlaceholder')}
                aria-label={t('homeNewsletterPlaceholder')}
              />
              <button type="submit" className="btn btn-primary">
                {t('homeNewsletterCta')}
                <ArrowRight size={16} className="flip-rtl" />
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
