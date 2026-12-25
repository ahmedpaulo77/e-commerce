import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShieldCheck, ShoppingBag, Trash2, Truck, X } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useLang } from '../i18n';
import { formatMoney } from '../lib/format';
import { SmartImage } from './SmartImage';

export function CartDrawer() {
  const { items, count, subtotal, isOpen, closeCart, updateQuantity, removeItem } = useCart();
  const { pick, t } = useLang();
  const toast = useToast();

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeCart();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, closeCart]);

  const handleDecrease = (variantId: string, current: number) => {
    if (current <= 1) return;
    updateQuantity(variantId, current - 1);
  };

  const handleIncrease = (variantId: string, current: number, stock: number) => {
    const result = updateQuantity(variantId, current + 1);
    if (result.capped) toast.info(t('productStockLimit', { count: stock }));
  };

  return (
    <>
      <div
        className={`drawer-backdrop ${isOpen ? 'is-visible' : ''}`}
        onClick={closeCart}
        aria-hidden="true"
      />
      <aside
        className={`cart-drawer ${isOpen ? 'is-open' : ''}`}
        aria-hidden={!isOpen}
        aria-label={t('cartTitle')}
        role="dialog"
        aria-modal="true"
      >
        <header className="cart-drawer-head">
          <div>
            <span className="eyebrow">{t('cartTitle')}</span>
            <h2>
              {count > 0 ? t('cartItems', { count }) : t('cartEmpty')}
            </h2>
          </div>
          <button type="button" className="icon-btn ghost" onClick={closeCart} aria-label={t('cartClose')}>
            <X size={19} />
          </button>
        </header>

        {items.length === 0 ? (
          <div className="cart-empty">
            <span className="empty-orb">
              <ShoppingBag size={30} />
            </span>
            <h3>{t('cartEmpty')}</h3>
            <p>{t('cartEmptyText')}</p>
            <Link to="/shop" className="btn btn-primary" onClick={closeCart}>
              {t('cartStartShopping')}
              <ArrowRight size={17} className="flip-rtl" />
            </Link>
          </div>
        ) : (
          <>
            <div className="cart-items">
              {items.map((item) => (
                <article className="cart-item" key={item.variantId}>
                  <Link to={`/product/${item.slug}`} className="cart-item-image" onClick={closeCart}>
                    <SmartImage src={item.imageUrl} alt={pick(item.nameEn, item.nameAr)} />
                  </Link>
                  <div className="cart-item-copy">
                    <div className="cart-item-top">
                      <Link to={`/product/${item.slug}`} className="cart-item-title" onClick={closeCart}>
                        {pick(item.nameEn, item.nameAr)}
                      </Link>
                      <button
                        type="button"
                        className="cart-item-remove"
                        onClick={() => removeItem(item.variantId)}
                        aria-label={t('cartRemove')}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <p className="cart-item-variant">
                      <span className="swatch-dot xs" style={{ background: item.colorHex }} />
                      {pick(item.variantLabelEn, item.variantLabelAr)} · {item.sku}
                    </p>
                    <div className="cart-item-bottom">
                      <div className="qty-stepper sm">
                        <button
                          type="button"
                          onClick={() => handleDecrease(item.variantId, item.quantity)}
                          disabled={item.quantity <= 1}
                          aria-label="Decrease quantity"
                        >
                          <Minus size={13} />
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => handleIncrease(item.variantId, item.quantity, item.stock)}
                          disabled={item.quantity >= item.stock}
                          aria-label="Increase quantity"
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                      <strong className="cart-item-price">{formatMoney(item.price * item.quantity)}</strong>
                    </div>
                    {item.quantity >= item.stock && (
                      <span className="cart-stock-note">{t('cartStockLimit', { count: item.stock })}</span>
                    )}
                  </div>
                </article>
              ))}
            </div>

            <footer className="cart-drawer-foot">
              <div className="cart-perks">
                <span>
                  <Truck size={15} /> {t('productFreeShipping')}
                </span>
                <span>
                  <ShieldCheck size={15} /> {t('productSecure')}
                </span>
              </div>
              <div className="cart-subtotal-row">
                <span>{t('cartSubtotal')}</span>
                <strong className="tabular">{formatMoney(subtotal)}</strong>
              </div>
              <p className="cart-note">{t('cartShippingNote')}</p>
              <Link to="/checkout" className="btn btn-primary btn-block btn-lg" onClick={closeCart}>
                {t('cartCheckout')}
                <ArrowRight size={18} className="flip-rtl" />
              </Link>
              <button type="button" className="btn btn-ghost btn-block" onClick={closeCart}>
                {t('cartContinue')}
              </button>
              <p className="cart-saved">{t('cartSaved')}</p>
            </footer>
          </>
        )}
      </aside>
    </>
  );
}
