import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CartItem, Product, Variant } from '../types';

interface CartContextValue {
  items: CartItem[];
  count: number;
  subtotal: number;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addItem: (item: Omit<CartItem, 'quantity'>, quantity?: number) => { added: number; capped: boolean };
  updateQuantity: (variantId: string, quantity: number) => { capped: boolean };
  removeItem: (variantId: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = 'hd_cart_v1';

function readInitialCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CartItem[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        typeof item.variantId === 'string' &&
        typeof item.price === 'number' &&
        typeof item.quantity === 'number' &&
        item.quantity > 0
    );
  } catch {
    return [];
  }
}

export function cartItemFromVariant(product: Product, variant: Variant): Omit<CartItem, 'quantity'> {
  return {
    variantId: variant.id,
    productId: product.id,
    slug: product.slug,
    nameEn: product.nameEn,
    nameAr: product.nameAr,
    variantLabelEn: variant.labelEn,
    variantLabelAr: variant.labelAr,
    colorHex: variant.colorHex,
    imageUrl: product.imageUrl,
    price: variant.price,
    compareAtPrice: variant.compareAtPrice,
    sku: variant.sku,
    stock: variant.stock,
  };
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(readInitialCart);
  const [isOpen, setOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Storage can be unavailable in private mode; the in-memory cart still works.
    }
  }, [items]);

  const openCart = useCallback(() => setOpen(true), []);
  const closeCart = useCallback(() => setOpen(false), []);

  const addItem = useCallback(
    (item: Omit<CartItem, 'quantity'>, quantity = 1) => {
      const existing = items.find((entry) => entry.variantId === item.variantId);
      const currentQty = existing?.quantity ?? 0;
      const desired = Math.min(item.stock, currentQty + quantity);
      const added = Math.max(0, desired - currentQty);
      const capped = desired < currentQty + quantity;
      if (added > 0) {
        setItems((prev) => {
          if (existing) {
            return prev.map((entry) =>
              entry.variantId === item.variantId ? { ...entry, ...item, quantity: desired } : entry
            );
          }
          return [...prev, { ...item, quantity: desired }];
        });
      }
      return { added, capped };
    },
    [items]
  );

  const updateQuantity = useCallback(
    (variantId: string, quantity: number) => {
      const entry = items.find((item) => item.variantId === variantId);
      if (!entry) return { capped: false };
      if (quantity <= 0) {
        setItems((prev) => prev.filter((item) => item.variantId !== variantId));
        return { capped: false };
      }
      const nextQty = Math.min(entry.stock, quantity);
      setItems((prev) =>
        prev.map((item) => (item.variantId === variantId ? { ...item, quantity: nextQty } : item))
      );
      return { capped: nextQty < quantity };
    },
    [items]
  );

  const removeItem = useCallback((variantId: string) => {
    setItems((prev) => prev.filter((entry) => entry.variantId !== variantId));
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const value = useMemo<CartContextValue>(() => {
    const count = items.reduce((sum, item) => sum + item.quantity, 0);
    const subtotal = Math.round(items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100;
    return {
      items,
      count,
      subtotal,
      isOpen,
      openCart,
      closeCart,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
    };
  }, [items, isOpen, openCart, closeCart, addItem, updateQuantity, removeItem, clearCart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
