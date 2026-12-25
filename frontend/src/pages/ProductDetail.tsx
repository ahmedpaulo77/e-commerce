import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronRight,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
} from 'lucide-react';
import { ApiError, api } from '../lib/api';
import type { Product, Variant } from '../types';
import { useLang } from '../i18n';
import { SmartImage } from '../components/SmartImage';
import { ProductCard } from '../components/ProductCard';
import { cartItemFromVariant, useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { cn, formatMoney } from '../lib/format';

interface ProductResponse {
  product: Product;
  related: Product[];
}

function variantOption(variant: Variant, lang: 'en' | 'ar'): string {
  if (variant.capacity) return variant.capacity;
  if (variant.wattage) return variant.wattage;
  return lang === 'ar' ? 'القياسي' : 'Standard';
}

export default function ProductDetail() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { lang, pick, t } = useLang();
  const { addItem, openCart } = useCart();
  const toast = useToast();

  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [failed, setFailed] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setNotFound(false);
    setFailed(false);
    api
      .get<ProductResponse>(`/products/${slug}`)
      .then((res) => {
        if (!active) return;
        setProduct(res.product);
        setRelated(res.related);
        const defaultVariant = res.product.variants.find((variant) => variant.stock > 0) ?? res.product.variants[0];
        setSelectedVariantId(defaultVariant?.id ?? '');
        setQuantity(1);
        setActiveImage(0);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 404) setNotFound(true);
        else setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const selectedVariant = useMemo(
    () => product?.variants.find((variant) => variant.id === selectedVariantId) ?? product?.variants[0] ?? null,
    [product, selectedVariantId]
  );

  const colors = useMemo(() => {
    if (!product) return [];
    const seen = new Set<string>();
    return product.variants.filter((variant) => {
      if (seen.has(variant.colorNameEn)) return false;
      seen.add(variant.colorNameEn);
      return true;
    });
  }, [product]);

  const options = useMemo(() => {
    if (!product) return [];
    const seen = new Set<string>();
    return product.variants.filter((variant) => {
      const key = variantOption(variant, 'en');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [product]);

  const gallery = useMemo(() => {
    if (!product) return [];
    const all = [product.imageUrl, ...(product.gallery ?? [])].filter(Boolean);
    return Array.from(new Set(all));
  }, [product]);

  useEffect(() => {
    if (gallery.length && activeImage >= gallery.length) setActiveImage(0);
  }, [gallery, activeImage]);

  const selectColor = (colorNameEn: string) => {
    if (!product || !selectedVariant) return;
    const currentOption = variantOption(selectedVariant, 'en');
    const sameConfig = product.variants.find(
      (variant) => variant.colorNameEn === colorNameEn && variantOption(variant, 'en') === currentOption
    );
    const next =
      sameConfig ??
      product.variants.find((variant) => variant.colorNameEn === colorNameEn && variant.stock > 0) ??
      product.variants.find((variant) => variant.colorNameEn === colorNameEn);
    if (next) {
      setSelectedVariantId(next.id);
      setQuantity((value) => Math.min(value, Math.max(1, next.stock)));
    }
  };

  const selectOption = (optionKey: string) => {
    if (!product || !selectedVariant) return;
    const sameColor = product.variants.find(
      (variant) => variant.colorNameEn === selectedVariant.colorNameEn && variantOption(variant, 'en') === optionKey
    );
    const next =
      sameColor ??
      product.variants.find((variant) => variantOption(variant, 'en') === optionKey && variant.stock > 0) ??
      product.variants.find((variant) => variantOption(variant, 'en') === optionKey);
    if (next) {
      setSelectedVariantId(next.id);
      setQuantity((value) => Math.min(value, Math.max(1, next.stock)));
    }
  };

  const changeQuantity = (next: number) => {
    if (!selectedVariant) return;
    if (next > selectedVariant.stock) {
      toast.info(t('productStockLimit', { count: selectedVariant.stock }));
      return;
    }
    setQuantity(Math.max(1, next));
  };

  const handleAdd = (goToCheckout = false) => {
    if (!product || !selectedVariant) return;
    if (selectedVariant.stock <= 0) {
      toast.error(t('productOutOfStock'));
      return;
    }
    const result = addItem(cartItemFromVariant(product, selectedVariant), quantity);
    if (result.added > 0) {
      if (result.capped) toast.info(t('productStockLimit', { count: selectedVariant.stock }));
      if (goToCheckout) {
        navigate('/checkout');
      } else {
        toast.success(`${t('productAdded')} · ${pick(product.nameEn, product.nameAr)}`);
        openCart();
      }
    } else {
      toast.info(t('productNoMoreStock'));
    }
  };

  if (loading) {
    return (
      <div className="container product-page">
        <div className="skeleton skeleton-line w-30 breadcrumb-skeleton" />
        <div className="product-detail-grid">
          <div className="skeleton product-gallery-skeleton" />
          <div className="product-info-skeleton">
            <span className="skeleton skeleton-line w-30" />
            <span className="skeleton skeleton-line w-90 tall" />
            <span className="skeleton skeleton-line w-70 tall" />
            <span className="skeleton skeleton-line w-40" />
            <span className="skeleton skeleton-line w-100" />
            <span className="skeleton skeleton-line w-90" />
            <span className="skeleton skeleton-line w-60" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound || failed || !product) {
    return (
      <div className="container product-page">
        <div className="empty-panel tall">
          <span className="empty-orb">
            <ShoppingBag size={30} />
          </span>
          <h2>{t('productNotFound')}</h2>
          <p>{t('productNotFoundText')}</p>
          <Link to="/shop" className="btn btn-primary">
            {t('productBackToShop')}
            <ArrowRight size={17} className="flip-rtl" />
          </Link>
        </div>
      </div>
    );
  }

  const variant = selectedVariant!;
  const outOfStock = variant.stock <= 0;
  const lowStock = !outOfStock && variant.stock <= variant.lowStockThreshold;
  const discountPercent =
    variant.compareAtPrice && variant.compareAtPrice > variant.price
      ? Math.round(((variant.compareAtPrice - variant.price) / variant.compareAtPrice) * 100)
      : 0;
  const currentOption = variantOption(variant, 'en');
  const displayOption = (item: Variant) =>
    item.capacity || item.wattage || (lang === 'ar' ? 'القياسي' : 'Standard');

  return (
    <div className="product-page">
      <div className="container">
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <Link to="/">{t('productHome')}</Link>
          <ChevronRight size={14} className="flip-rtl" />
          <Link to="/shop">{t('productShop')}</Link>
          <ChevronRight size={14} className="flip-rtl" />
          <Link to={`/shop?category=${product.category.slug}`}>{pick(product.category.nameEn, product.category.nameAr)}</Link>
          <ChevronRight size={14} className="flip-rtl" />
          <span>{pick(product.nameEn, product.nameAr)}</span>
        </nav>

        <div className="product-detail-grid">
          <div className="product-gallery">
            <div className="product-main-image">
              <SmartImage
                src={gallery[activeImage]}
                alt={pick(product.nameEn, product.nameAr)}
                loading="eager"
              />
              <div className="product-main-badges">
                {discountPercent > 0 && <span className="badge badge-coral">−{discountPercent}%</span>}
                {product.isBestSeller && <span className="badge badge-ink">{t('shopSortBestSelling')}</span>}
              </div>
              <span className="image-hint">{pick('Real product photo', 'صورة حقيقية للمنتج')}</span>
            </div>
            {gallery.length > 1 && (
              <div className="product-thumbs">
                {gallery.map((image, index) => (
                  <button
                    key={`${image}-${index}`}
                    type="button"
                    className={cn('product-thumb', activeImage === index && 'is-active')}
                    onClick={() => setActiveImage(index)}
                    aria-label={`${pick('View image', 'عرض الصورة')} ${index + 1}`}
                  >
                    <SmartImage src={image} alt={`${pick(product.nameEn, product.nameAr)} ${index + 1}`} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="product-info">
            <div className="product-info-topline">
              <span className="eyebrow">{pick(product.category.nameEn, product.category.nameAr)}</span>
              <span className="product-brand-chip">{product.brand}</span>
            </div>
            <h1>{pick(product.nameEn, product.nameAr)}</h1>

            <div className="product-rating-row">
              <span className="stars">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Star
                    key={index}
                    size={15}
                    fill={index < Math.round(product.rating) ? 'currentColor' : 'none'}
                    className={index < Math.round(product.rating) ? 'is-filled' : ''}
                  />
                ))}
              </span>
              <strong>{product.rating.toFixed(1)}</strong>
              <span>{t('productReviews', { count: product.reviewCount })}</span>
            </div>

            <div className="product-price-block">
              <div className="product-price-main">
                <strong>{formatMoney(variant.price)}</strong>
                {variant.compareAtPrice && variant.compareAtPrice > variant.price && (
                  <del>{formatMoney(variant.compareAtPrice)}</del>
                )}
                {discountPercent > 0 && <span className="save-chip">{pick('Save', 'وفّر')} {discountPercent}%</span>}
              </div>
              <span className="price-tax-note">{pick('Tax included · USD', 'شامل الضريبة · بالدولار')}</span>
            </div>

            <div className="product-badge-row">
              <span className="info-chip">
                <ShieldCheck size={16} /> {t('productWarranty', { months: product.warrantyMonths })}
              </span>
              <span className="info-chip">
                <BadgeCheck size={16} /> {t('productGenuine')}
              </span>
            </div>

            <p className="product-description">{pick(product.descriptionEn, product.descriptionAr)}</p>

            <div className="variant-panel">
              <div className="variant-group">
                <div className="variant-label-row">
                  <span className="variant-label">{t('productSelectColor')}</span>
                  <strong>{pick(variant.colorNameEn, variant.colorNameAr)}</strong>
                </div>
                <div className="color-options">
                  {colors.map((colorVariant) => {
                    const active = colorVariant.colorNameEn === variant.colorNameEn;
                    return (
                      <button
                        key={colorVariant.colorNameEn}
                        type="button"
                        className={cn('color-option', active && 'is-active')}
                        onClick={() => selectColor(colorVariant.colorNameEn)}
                        title={pick(colorVariant.colorNameEn, colorVariant.colorNameAr)}
                        aria-pressed={active}
                      >
                        <span className="color-swatch" style={{ background: colorVariant.colorHex }} />
                        <span>{pick(colorVariant.colorNameEn, colorVariant.colorNameAr)}</span>
                        {active && <Check size={14} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {options.length > 1 && (
                <div className="variant-group">
                  <div className="variant-label-row">
                    <span className="variant-label">{t('productSelectOption')}</span>
                    <strong>{displayOption(variant)}</strong>
                  </div>
                  <div className="option-options">
                    {options.map((optionVariant) => {
                      const key = variantOption(optionVariant, 'en');
                      const active = key === currentOption;
                      const availableInColor = product.variants.some(
                        (item) => item.colorNameEn === variant.colorNameEn && variantOption(item, 'en') === key
                      );
                      const anyInStock = product.variants.some(
                        (item) => variantOption(item, 'en') === key && item.stock > 0
                      );
                      return (
                        <button
                          key={key}
                          type="button"
                          className={cn('option-chip', active && 'is-active', !availableInColor && 'is-alt')}
                          onClick={() => selectOption(key)}
                          aria-pressed={active}
                          title={
                            availableInColor
                              ? undefined
                              : pick('Selecting this switches color', 'اختيار هذا يغيّر اللون تلقائيًا')
                          }
                        >
                          {displayOption(optionVariant)}
                          {!anyInStock && <span className="option-soldout">{t('shopOutOfStock')}</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="stock-line">
              <span className={cn('stock-dot', outOfStock ? 'is-out' : lowStock ? 'is-low' : 'is-ok')} />
              <strong className={cn(outOfStock ? 'text-coral' : lowStock ? 'text-amber' : 'text-emerald')}>
                {outOfStock
                  ? t('productOutOfStock')
                  : lowStock
                    ? t('productOnlyLeft', { count: variant.stock })
                    : t('productStockAvailable', { count: variant.stock })}
              </strong>
              <span className="stock-sku">
                {t('productSku')}: <bdi>{variant.sku}</bdi>
              </span>
            </div>

            <div className="product-buy-row">
              <div className="qty-stepper">
                <button
                  type="button"
                  onClick={() => changeQuantity(quantity - 1)}
                  disabled={outOfStock || quantity <= 1}
                  aria-label="Decrease quantity"
                >
                  <Minus size={16} />
                </button>
                <span>{outOfStock ? 0 : quantity}</span>
                <button
                  type="button"
                  onClick={() => changeQuantity(quantity + 1)}
                  disabled={outOfStock || quantity >= variant.stock}
                  aria-label="Increase quantity"
                >
                  <Plus size={16} />
                </button>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-lg product-add-btn"
                onClick={() => handleAdd(false)}
                disabled={outOfStock}
              >
                <ShoppingBag size={18} />
                {outOfStock ? t('shopOutOfStock') : t('productAddToCart')}
              </button>
              <button
                type="button"
                className="btn btn-glass btn-lg product-buy-now"
                onClick={() => handleAdd(true)}
                disabled={outOfStock}
              >
                {t('productBuyNow')}
              </button>
            </div>

            <div className="product-perks">
              <span>
                <Truck size={16} />
                {t('productFreeShipping')}
              </span>
              <span>
                <RotateCcw size={16} />
                {pick('30-day easy returns', 'إرجاع سهل خلال 30 يومًا')}
              </span>
              <span>
                <ShieldCheck size={16} />
                {t('productSecure')}
              </span>
            </div>
          </div>
        </div>

        <div className="product-extra-grid">
          <section className="panel product-specs-panel">
            <h2>{t('productTechSpecs')}</h2>
            {product.specs.length > 0 ? (
              <div className="spec-table-wrap">
                <table className="spec-table">
                  <tbody>
                    {product.specs.map((spec, index) => (
                      <tr key={`${spec.labelEn}-${index}`}>
                        <th>{pick(spec.labelEn, spec.labelAr)}</th>
                        <td>{pick(spec.valueEn, spec.valueAr)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>{t('productSpecsEmpty')}</p>
            )}
          </section>

          <aside className="product-support-stack">
            <section className="panel support-card">
              <span className="support-icon tone-cobalt">
                <Truck size={20} />
              </span>
              <h3>{t('productDeliveryReturns')}</h3>
              <p>
                {t('productDeliveryText', {
                  fee: '$4.00',
                  city: pick('Cairo', 'القاهرة'),
                  threshold: '$120',
                })}
              </p>
              <p>{t('productReturnsText')}</p>
            </section>
            <section className="panel support-card">
              <span className="support-icon tone-emerald">
                <ShieldCheck size={20} />
              </span>
              <h3>{t('productWarranty', { months: product.warrantyMonths })}</h3>
              <p>{t('productWarrantyText', { months: product.warrantyMonths })}</p>
              <Link to="/track" className="text-link">
                {t('trackAnother')} <ArrowRight size={14} className="flip-rtl" />
              </Link>
            </section>
          </aside>
        </div>

        {related.length > 0 && (
          <section className="product-related">
            <div className="section-heading section-heading-row">
              <div>
                <span className="eyebrow">{pick('Complete the setup', 'أكمل تجهيزاتك')}</span>
                <h2>{t('productRelatedTitle')}</h2>
                <p>{t('productRelatedSubtitle')}</p>
              </div>
              <Link to={`/shop?category=${product.category.slug}`} className="btn btn-glass">
                {t('viewAll')}
                <ArrowRight size={16} className="flip-rtl" />
              </Link>
            </div>
            <div className="product-grid">
              {related.slice(0, 4).map((item, index) => (
                <ProductCard key={item.id} product={item} index={index} />
              ))}
            </div>
          </section>
        )}

        <div className="product-back-row">
          <Link to="/shop" className="text-link">
            <ArrowLeft size={15} className="flip-rtl" /> {t('productBackToShop')}
          </Link>
        </div>
      </div>
    </div>
  );
}
