import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PackageSearch, SlidersHorizontal, Star, X } from 'lucide-react';
import { api } from '../lib/api';
import type { Category, Product, ProductMeta } from '../types';
import { useLang } from '../i18n';
import { ProductCard } from '../components/ProductCard';
import { cn, formatMoney } from '../lib/format';

interface ProductsResponse {
  items: Product[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

const SORT_OPTIONS = [
  { value: 'featured', key: 'shopSortFeatured' },
  { value: 'best_selling', key: 'shopSortBestSelling' },
  { value: 'price_asc', key: 'shopSortPriceAsc' },
  { value: 'price_desc', key: 'shopSortPriceDesc' },
  { value: 'rating', key: 'shopSortRating' },
  { value: 'newest', key: 'shopSortNewest' },
] as const;

export default function Shop() {
  const { t, pick } = useLang();
  const [searchParams, setSearchParams] = useSearchParams();

  const search = searchParams.get('search') ?? '';
  const category = searchParams.get('category') ?? '';
  const brandsParam = searchParams.get('brand') ?? '';
  const selectedBrands = useMemo(() => brandsParam.split(',').filter(Boolean), [brandsParam]);
  const inStock = searchParams.get('inStock') === 'true';
  const sort = searchParams.get('sort') ?? 'featured';
  const minPrice = searchParams.get('minPrice') ?? '';
  const maxPrice = searchParams.get('maxPrice') ?? '';

  const [categories, setCategories] = useState<Category[]>([]);
  const [meta, setMeta] = useState<ProductMeta | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [minInput, setMinInput] = useState(minPrice);
  const [maxInput, setMaxInput] = useState(maxPrice);
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    setMinInput(minPrice);
    setMaxInput(maxPrice);
  }, [minPrice, maxPrice]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    Promise.all([
      api.get<{ items: Category[] }>('/categories'),
      api.get<ProductMeta>('/products/meta'),
    ])
      .then(([categoryRes, metaRes]) => {
        setCategories(categoryRes.items);
        setMeta(metaRes);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams();
    query.set('limit', '48');
    query.set('sort', sort);
    if (debouncedSearch.trim()) query.set('search', debouncedSearch.trim());
    if (category) query.set('category', category);
    if (brandsParam) query.set('brand', brandsParam);
    if (inStock) query.set('inStock', 'true');
    if (minPrice !== '') query.set('minPrice', minPrice);
    if (maxPrice !== '') query.set('maxPrice', maxPrice);

    setLoading(true);
    setError(false);
    api
      .get<ProductsResponse>(`/products?${query.toString()}`, { signal: controller.signal })
      .then((res) => {
        setProducts(res.items);
        setTotal(res.total);
      })
      .catch((err: Error) => {
        if (err.name === 'AbortError') return;
        setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [debouncedSearch, category, brandsParam, inStock, sort, minPrice, maxPrice, reloadToken]);

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === '') next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const clearFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
    setMinInput('');
    setMaxInput('');
  };

  const toggleBrand = (brand: string) => {
    const nextBrands = selectedBrands.includes(brand)
      ? selectedBrands.filter((item) => item !== brand)
      : [...selectedBrands, brand];
    updateParams({ brand: nextBrands.join(',') || null });
  };

  const applyPrice = () => {
    updateParams({
      minPrice: minInput.trim() === '' ? null : String(Math.max(0, Number(minInput) || 0)),
      maxPrice: maxInput.trim() === '' ? null : String(Math.max(0, Number(maxInput) || 0)),
    });
  };

  const activeFilterCount =
    (category ? 1 : 0) + selectedBrands.length + (inStock ? 1 : 0) + (minPrice ? 1 : 0) + (maxPrice ? 1 : 0);

  return (
    <div className="shop-page">
      <section className="page-hero">
        <div className="container page-hero-inner">
          <div>
            <span className="eyebrow">{t('shopEyebrow')}</span>
            <h1>{t('shopTitle')}</h1>
            <p>{t('shopSubtitle')}</p>
          </div>
          <div className="page-hero-stat">
            <strong>{meta?.totalProducts ?? 16}</strong>
            <span>{t('shopResults', { count: meta?.totalProducts ?? 16 })}</span>
          </div>
        </div>
      </section>

      <section className="container shop-layout">
        <div className="shop-toolbar">
          <label className="search-field">
            <PackageSearch size={18} />
            <input
              type="search"
              value={search}
              onChange={(event) => updateParams({ search: event.target.value || null })}
              placeholder={t('shopSearchPlaceholder')}
              aria-label={t('shopSearchLabel')}
            />
            {search && (
              <button type="button" onClick={() => updateParams({ search: null })} aria-label={t('shopClearFilters')}>
                <X size={16} />
              </button>
            )}
          </label>

          <div className="shop-toolbar-actions">
            <button
              type="button"
              className="btn btn-glass filters-toggle"
              onClick={() => setFiltersOpen(true)}
            >
              <SlidersHorizontal size={16} />
              {t('shopFilters')}
              {activeFilterCount > 0 && <span className="count-badge">{activeFilterCount}</span>}
            </button>
            <label className="sort-select">
              <span>{t('shopSortBy')}</span>
              <select value={sort} onChange={(event) => updateParams({ sort: event.target.value })}>
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {t(option.key)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="shop-content">
          <div
            className={cn('filters-backdrop', filtersOpen && 'is-visible')}
            onClick={() => setFiltersOpen(false)}
            aria-hidden="true"
          />
          <aside className={cn('shop-filters', filtersOpen && 'is-open')} aria-label={t('shopFilters')}>
            <div className="filters-head">
              <h2>{t('shopFilters')}</h2>
              <button
                type="button"
                className="icon-btn ghost filters-close"
                onClick={() => setFiltersOpen(false)}
                aria-label={t('close')}
              >
                <X size={18} />
              </button>
            </div>

            <div className="filter-group">
              <h3>{t('shopCategory')}</h3>
              <div className="filter-pills vertical">
                <button
                  type="button"
                  className={cn('filter-pill', !category && 'is-active')}
                  onClick={() => updateParams({ category: null })}
                >
                  <span>{t('shopAll')}</span>
                </button>
                {categories.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={cn('filter-pill', category === item.slug && 'is-active')}
                    onClick={() => updateParams({ category: item.slug })}
                  >
                    <span>{pick(item.nameEn, item.nameAr)}</span>
                    <small>{item._count?.products ?? 0}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="filter-group">
              <h3>{t('shopPriceRange')}</h3>
              <div className="price-inputs">
                <label>
                  <span>{t('shopMin')}</span>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={minInput}
                    placeholder={meta ? String(meta.priceMin) : '0'}
                    onChange={(event) => setMinInput(event.target.value)}
                    onKeyDown={(event) => event.key === 'Enter' && applyPrice()}
                  />
                </label>
                <span className="price-dash">–</span>
                <label>
                  <span>{t('shopMax')}</span>
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={maxInput}
                    placeholder={meta ? String(meta.priceMax) : '250'}
                    onChange={(event) => setMaxInput(event.target.value)}
                    onKeyDown={(event) => event.key === 'Enter' && applyPrice()}
                  />
                </label>
              </div>
              <div className="price-presets">
                <button type="button" onClick={() => updateParams({ minPrice: null, maxPrice: '50' })}>
                  Under $50
                </button>
                <button type="button" onClick={() => updateParams({ minPrice: '50', maxPrice: '100' })}>
                  $50–$100
                </button>
                <button type="button" onClick={() => updateParams({ minPrice: '100', maxPrice: null })}>
                  $100+
                </button>
              </div>
              <button type="button" className="btn btn-soft btn-sm btn-block" onClick={applyPrice}>
                {t('shopApplyPrice')}
              </button>
              {meta && (
                <p className="filter-hint">
                  {formatMoney(meta.priceMin, { decimals: false })} – {formatMoney(meta.priceMax, { decimals: false })}
                </p>
              )}
            </div>

            <div className="filter-group">
              <h3>{t('shopBrand')}</h3>
              <div className="filter-checks">
                {(meta?.brands ?? []).map((brand) => (
                  <label key={brand} className="check-row">
                    <input
                      type="checkbox"
                      checked={selectedBrands.includes(brand)}
                      onChange={() => toggleBrand(brand)}
                    />
                    <span className="check-ui" />
                    <span>{brand}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="filter-group">
              <label className="toggle-row">
                <span>{t('shopInStockOnly')}</span>
                <input
                  type="checkbox"
                  checked={inStock}
                  onChange={(event) => updateParams({ inStock: event.target.checked ? 'true' : null })}
                />
                <span className="toggle-ui" />
              </label>
            </div>

            <button type="button" className="btn btn-ghost btn-block filters-clear" onClick={clearFilters}>
              {t('shopClearFilters')}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-block filters-mobile-apply"
              onClick={() => setFiltersOpen(false)}
            >
              {t('shopMobileApply', { count: total })}
            </button>
          </aside>

          <div className="shop-results">
            <div className="shop-results-head">
              <div>
                <h2>{t('shopResults', { count: total })}</h2>
                {category && (
                  <span className="results-context">
                    <Star size={13} fill="currentColor" />
                    {pick(
                      categories.find((item) => item.slug === category)?.nameEn ?? category,
                      categories.find((item) => item.slug === category)?.nameAr ?? category
                    )}
                  </span>
                )}
              </div>
              {activeFilterCount > 0 && (
                <button type="button" className="text-btn" onClick={clearFilters}>
                  {t('shopClearFilters')}
                </button>
              )}
            </div>

            {error ? (
              <div className="empty-panel">
                <PackageSearch size={34} />
                <h3>{t('errorGeneric')}</h3>
                <button type="button" className="btn btn-primary" onClick={() => setReloadToken((value) => value + 1)}>
                  {t('retry')}
                </button>
              </div>
            ) : loading ? (
              <div className="product-grid shop-grid">
                {Array.from({ length: 8 }).map((_, index) => (
                  <div key={index} className="product-card product-card-skeleton">
                    <div className="skeleton skeleton-media" />
                    <div className="skeleton-lines">
                      <span className="skeleton skeleton-line w-40" />
                      <span className="skeleton skeleton-line w-90" />
                      <span className="skeleton skeleton-line w-70" />
                      <span className="skeleton skeleton-line w-50" />
                    </div>
                  </div>
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="empty-panel">
                <span className="empty-orb">
                  <PackageSearch size={30} />
                </span>
                <h3>{t('shopNoProducts')}</h3>
                <p>{t('shopNoProductsText')}</p>
                <button type="button" className="btn btn-primary" onClick={clearFilters}>
                  {t('shopResetFilters')}
                </button>
              </div>
            ) : (
              <div className="product-grid shop-grid">
                {products.map((product, index) => (
                  <ProductCard key={product.id} product={product} index={index} />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
