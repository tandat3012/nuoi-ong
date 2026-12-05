'use client';

import * as React from 'react';
import { getProductStore } from '../../products/api/product.api';
import type { AddToCartInput, CartContextValue } from '../types/cart';
import {
  calculateCartTotals,
  CART_STORAGE_KEY,
  cartReducer,
  initialCartState,
  deserializeCart,
  isValidCartInput,
  reconcileCartItems,
  serializeCart,
  type CartCatalogResult,
} from '../components/cart.logic';

const CartContext = React.createContext<CartContextValue | null>(null);

export interface CartProviderProps {
  children: React.ReactNode;
}

export function CartProvider({ children }: CartProviderProps) {
  const [state, reactDispatch] = React.useReducer(
    cartReducer,
    initialCartState,
  );
  const stateRef = React.useRef(state);
  React.useLayoutEffect(() => {
    stateRef.current = state;
  }, [state]);
  const dispatch = React.useCallback(
    (action: Parameters<typeof cartReducer>[1]) => {
      stateRef.current = cartReducer(stateRef.current, action);
      reactDispatch(action);
    },
    [],
  );
  const { items, isHydrated, lastAddedItem } = state;
  const reconciliation = React.useRef(0);
  const checkoutSubmittingRef = React.useRef(false);
  const storageReadable = React.useRef(false);
  const [isReconciling, setIsReconciling] = React.useState(false);
  const [isCheckoutSubmitting, setIsCheckoutSubmitting] = React.useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = React.useState(false);
  const [storageNotice, setStorageNotice] = React.useState<string | null>(null);
  const [storageRestoreFailed, setStorageRestoreFailed] = React.useState(false);

  // 1. Safe Client Hydration: Read from localStorage only after mount
  React.useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          const raw = window.localStorage.getItem(CART_STORAGE_KEY);
          storageReadable.current = true;
          const restored = deserializeCart(raw);
          dispatch({ type: 'restore', items: restored });
          setStorageNotice(null);
          setStorageRestoreFailed(false);
        }
      } catch (err) {
        console.warn('[Cart] Failed to restore cart from storage:', err);
        setStorageNotice('Không thể khôi phục giỏ hàng đã lưu. Giỏ hàng hiện tại chỉ tồn tại trong phiên này; dữ liệu đã lưu chưa bị xóa.');
        setStorageRestoreFailed(true);
        dispatch({ type: 'restore', items: [] });
      }
    });

    return () => {
      active = false;
    };
  }, [dispatch]);

  // 2. Persistence: Save to localStorage only after initial hydration completes
  React.useEffect(() => {
    if (!isHydrated || !storageReadable.current) return;

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const payload = serializeCart(items);
        window.localStorage.setItem(CART_STORAGE_KEY, payload);
        window.setTimeout(() => setStorageNotice(null), 0);
      }
    } catch (err) {
      console.warn('[Cart] Failed to persist cart to storage:', err);
      window.setTimeout(() => setStorageNotice('Không lưu được giỏ hàng trên thiết bị. Các thay đổi hiện chỉ còn trong phiên hiện tại.'), 0);
    }
  }, [items, isHydrated]);

  // Catalog fields apply to current lines, never to a captured cart snapshot.
  const reconcileCart = React.useCallback(async () => {
    const currentItems = stateRef.current.items;
    if (!stateRef.current.isHydrated || currentItems.length === 0)
      return currentItems;
    const request = ++reconciliation.current;
    const slugs = [...new Set(currentItems.map((item) => item.productSlug))];
    dispatch({ type: 'pending', slugs });
    setIsReconciling(true);
    const catalog = new Map<string, CartCatalogResult>();
    await Promise.all(
      slugs.map(async (slug) => {
        try {
          const result = await getProductStore(slug);
          catalog.set(slug, result ? result.data : null);
        } catch {
          catalog.set(slug, 'error');
        }
      }),
    );
    if (request !== reconciliation.current) return stateRef.current.items;
    const snapshot = reconcileCartItems(stateRef.current.items, catalog);
    dispatch({ type: 'catalog', catalog });
    setIsReconciling(false);
    return snapshot;
  }, [dispatch]);

  // Reconcile once upon initial hydration if there are items
  React.useEffect(() => {
    if (isHydrated && items.length > 0) {
      queueMicrotask(() => {
        void reconcileCart();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated]);

  // 4. Cart actions using functional state updates
  const addItem = React.useCallback((input: AddToCartInput): boolean => {
    if (checkoutSubmittingRef.current || !isValidCartInput(input)) return false;
    dispatch({ type: 'add', input });

    return true;
  }, [dispatch]);

  const updateQuantity = React.useCallback((id: string, quantity: number) => {
    if (checkoutSubmittingRef.current) return;
    dispatch({ type: 'quantity', id, quantity });
  }, [dispatch]);

  const removeItem = React.useCallback((id: string) => {
    if (checkoutSubmittingRef.current) return;
    dispatch({ type: 'remove', id });
  }, [dispatch]);

  const clearCart = React.useCallback(() => {
    if (checkoutSubmittingRef.current) return;
    dispatch({ type: 'clear' });
  }, [dispatch]);

  const setCheckoutLock = React.useCallback((submitting: boolean) => {
    checkoutSubmittingRef.current = submitting;
    setIsCheckoutSubmitting(submitting);
  }, []);

  const openDrawer = React.useCallback(() => {
    setIsDrawerOpen(true);
  }, []);

  const closeDrawer = React.useCallback(() => {
    setIsDrawerOpen(false);
  }, []);

  // 5. Compute totals
  const totals = React.useMemo(() => calculateCartTotals(items), [items]);

  const value = React.useMemo<CartContextValue>(
    () => ({
      items,
      totalUnits: totals.totalUnits,
      distinctLines: totals.distinctLines,
      subtotal: totals.subtotal,
      isHydrated,
      isReconciling,
      isCheckoutSubmitting,
      storageNotice,
      storageRestoreFailed,
      isDrawerOpen,
      lastAddedItem,
      setIsDrawerOpen,
      openDrawer,
      closeDrawer,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      setCheckoutSubmitting: setCheckoutLock,
      reconcileCart,
    }),
    [
      items,
      totals.totalUnits,
      totals.distinctLines,
      totals.subtotal,
      isHydrated,
      isReconciling,
      isCheckoutSubmitting,
      storageNotice,
      storageRestoreFailed,
      isDrawerOpen,
      lastAddedItem,
      openDrawer,
      closeDrawer,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      setCheckoutLock,
      reconcileCart,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = React.useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a <CartProvider>');
  }
  return context;
}

export function useOptionalCart(): CartContextValue | null {
  return React.useContext(CartContext);
}
