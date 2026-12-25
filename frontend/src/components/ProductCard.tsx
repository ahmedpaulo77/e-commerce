import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Plus, Star } from 'lucide-react';
import type { Product } from '../types';
import { useLang } from '../i18n';
import { useCart, cartItemFromVariant } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { cn, formatMoney } from '../lib/format';
import { SmartImage } from './SmartImage';

interface ProductCardProps {
  product: Product;
  index?: number;
  compact?: boolean;
}

export function ProductCard({ product, index = 0, compact = false }: ProductCardProps) {
  const { lang, pick, t } = useLang();
  const { addItem } = useCart();
  const toast = useToast();
  const defaultVariant = product.variants.find((v) => v.stock > 0) ?? null;
  const hasPriceRange = product.priceMin !== product.priceMax;

  const handleQuickAdd = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (!defaultVariant) {
      toast.error(t('shopOutOfStock'));
      return;
    }
    const result = addItem(cartItemFromVariant(product, defaultVariant), 1);
    if (result.added > 0) {
      toast.success(`${t('productAdded')} · ${pick(product.nameEn, product.nameAr)}`);
    } else if (result.capped) {
      toast.info(t('productStockLimit', { count: defaultVariant.stock }));
    }
  };

  return (
    <article className={cn('product-card', compact && 'product-card-compact')} style={{ animationDelay: `${index * 45}ms` }}>
      <Link to={`/product/${product.slug}`} className="product-card-media">
        <SmartImage src={product.imageUrl} alt={pick(product.nameEn, product.nameAr)} className="product-card-image" loading="eager" />
        <div className="product-card-badges">
          {product.discountPercent > 0 && <span className="badge badge-coral">−{product.discountPercent}%</span>}
          {product.isBestSeller && <span className="badge badge-ink">{t('shopSortBestSelling')}</span>}
          {product.totalStock === 0 && <span className="badge badge-muted">{t('shopOutOfStock')}</span>}
        </div>
        <span className="product-card-open" aria-hidden="true">
          <ArrowUpRight size={16} />
        </span>
      </Link>

      <div className="product-card-body">
        <div className="product-card-meta">
          <span>{pick(product.category.nameEn, product.category.nameAr)}</span>
          <span className="rating-inline">
            <Star size={13} fill="currentColor" />
            {product.rating.toFixed(1)}
          </span>
        </div>
        <Link to={`/product/${product.slug}`} className="product-card-title">
          {pick(product.nameEn, product.nameAr)}
        </Link>
        <p className="product-card-desc">{pick(product.descriptionEn, product.descriptionAr)}</p>

        <div className="product-card-swatches">
          {product.variants.slice(0, 4).map((variant) => (
            <span
              key={variant.id}
              className="swatch-dot sm"
              style={{ background: variant.colorHex }}
              title={pick(variant.colorNameEn, variant.colorNameAr)}
            />
          ))}
          {product.variants.length > 4 && <span className="swatch-more">+{product.variants.length - 4}</span>}
          {defaultVariant && defaultVariant.stock <= defaultVariant.lowStockThreshold && (
            <span className="product-card-low">{t('shopLowStock', { count: defaultVariant.stock })}</span>
          )}
        </div>

        <div className="product-card-footer">
          <div className="product-price">
            {hasPriceRange && <small>{t('shopFrom')}</small>}
            <strong>{formatMoney(product.priceMin, { decimals: false })}</strong>
            {product.compareAtPrice && product.compareAtPrice > product.priceMin && (
              <del>{formatMoney(product.compareAtPrice, { decimals: false })}</del>
            )}
            {lang === 'ar' && <span className="price-currency">USD</span>}
          </div>
          <button
            type="button"
            className="icon-btn solid"
            onClick={handleQuickAdd}
            disabled={!defaultVariant}
            aria-label={t('shopAddToCart')}
            title={t('shopAddToCart')}
          >
            <Plus size={18} />
          </button>
        </div>
      </div>
    </article>
  );
}
