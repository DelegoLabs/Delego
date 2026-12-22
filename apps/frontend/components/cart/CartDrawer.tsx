"use client";

/**
 * Slide-out shopping cart drawer (#917).
 *
 * Accessible: uses role="dialog" + aria-modal, focus-trap on open,
 * Escape key to close. Quantity controls are labelled buttons.
 * Stroop subtotal is computed via BigInt in the CartProvider.
 */

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useCart } from "../../hooks/useCart";
import {
  SAVED_FOR_LATER_STORAGE_KEY,
  cartItemKey,
  readSavedForLater,
  writeSavedForLater,
  type CartItem,
} from "../../lib/cart";
import { MultiMerchantCheckout, type MultiMerchantCheckoutProps } from "./MultiMerchantCheckout";
import { CartPromoCode } from "./CartPromoCode";
import { useCartPromoCode } from "../../hooks/useCartPromoCode";
import { formatPromoStroops } from "../../lib/promoCode";
import { CartConflictModal } from "../CartConflictModal";
import { PriceDisplay } from "../storefront/PriceDisplay";

const MAX_QUANTITY = 99;
const QUANTITY_DEBOUNCE_MS = 250;

function clampQuantity(value: number, maxStock: number): number {
  const upperBound = Math.min(maxStock, MAX_QUANTITY);
  if (!Number.isFinite(value)) return 1;
  const truncated = Math.trunc(value);
  if (truncated < 1) return 1;
  if (truncated > upperBound) return upperBound;
  return truncated;
}

function sanitizeQuantityInput(raw: string): string {
  return raw.replace(/[^0-9]/g, "");
}

interface QuantityControlProps {
  item: CartItem;
}

function QuantityControl({ item }: QuantityControlProps) {
  const { setQuantity, removeItem } = useCart();

  const maxQuantity = Math.min(item.maxStock, MAX_QUANTITY);
  const [inputValue, setInputValue] = useState<string>(String(item.quantity));
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep local input in sync when the cart quantity changes externally
  useEffect(() => {
    setInputValue(String(item.quantity));
  }, [item.quantity]);

  // Clear any pending debounce on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        clearTimeout(debounceRef.current);
      }
    };
  }, []);

  const scheduleQuantityChange = (nextQuantity: number) => {
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      setQuantity(cartItemKey(item), clampQuantity(nextQuantity, item.maxStock));
    }, QUANTITY_DEBOUNCE_MS);
  };

  const decrement = () => {
    if (item.quantity <= 1) {
      removeItem(cartItemKey(item));
    } else {
      const next = clampQuantity(item.quantity - 1, item.maxStock);
      setInputValue(String(next));
      scheduleQuantityChange(next);
    }
  };

  const increment = () => {
    const next = clampQuantity(item.quantity + 1, item.maxStock);
    setInputValue(String(next));
    scheduleQuantityChange(next);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sanitized = sanitizeQuantityInput(e.target.value);
    setInputValue(sanitized);
    if (sanitized === "") return;
    const parsed = Number.parseInt(sanitized, 10);
    if (!Number.isFinite(parsed)) return;
    scheduleQuantityChange(parsed);
  };

  const handleInputBlur = () => {
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const parsed = Number.parseInt(inputValue, 10);
    const clamped = clampQuantity(Number.isFinite(parsed) ? parsed : item.quantity, item.maxStock);
    setInputValue(String(clamped));
    if (clamped !== item.quantity) {
      setQuantity(cartItemKey(item), clamped);
    }
  };

  const atMax = item.quantity >= maxQuantity;

  return (
    <div
      role="group"
      aria-label={`Quantity for ${item.title}`}
      style={{ display: "flex", alignItems: "center", gap: "0.375rem" }}
    >
      <button
        type="button"
        aria-label={`Decrease quantity of ${item.title}`}
        onClick={decrement}
        style={btnStyle}
      >
        −
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={`Quantity for ${item.title}`}
        aria-live="polite"
        value={inputValue}
        onChange={handleInputChange}
        onBlur={handleInputBlur}
        style={{
          width: "2.5rem",
          textAlign: "center",
          fontWeight: 600,
          fontSize: "0.875rem",
          border: "1px solid #d1d5db",
          borderRadius: "0.375rem",
          padding: "0.125rem 0.25rem",
        }}
      />
      <button
        type="button"
        aria-label={`Increase quantity of ${item.title}${atMax ? " (maximum reached)" : ""}`}
        onClick={increment}
        disabled={atMax}
        title={atMax ? `Maximum stock: ${maxQuantity}` : undefined}
        style={{ ...btnStyle, opacity: atMax ? 0.4 : 1, cursor: atMax ? "not-allowed" : "pointer" }}
      >
        +
      </button>
    </div>
  );
}

const btnStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: "1.75rem",
  height: "1.75rem",
  borderRadius: "0.375rem",
  border: "1px solid #d1d5db",
  background: "#f9fafb",
  fontWeight: 700,
  fontSize: "1rem",
  lineHeight: 1,
  cursor: "pointer",
  color: "#374151",
};

export { clampQuantity, sanitizeQuantityInput, MAX_QUANTITY };

export function CartDrawer({ signEscrow, refundEscrow, treasuries }: Pick<MultiMerchantCheckoutProps, "signEscrow" | "refundEscrow" | "treasuries"> = {}) {
  const {
    summary,
    drawerOpen,
    closeDrawer,
    addItem,
    removeItem,
    clearCart,
    canCheckout,
  } = useCart();
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const coupon = useCartPromoCode(summary.items);
  const [savedItems, setSavedItems] = useState<CartItem[]>(() =>
    readSavedForLater()
  );

  const [recoveryRequired, setRecoveryRequired] = useState(false);

  // Read the latest shared list before each mutation so tabs do not overwrite
  // saved items written by another tab.
  const updateSavedItems = (
    updater: (current: CartItem[]) => CartItem[]
  ) => {
    const next = updater(readSavedForLater());
    writeSavedForLater(next);
    setSavedItems(next);
  };

  // Keep this tab in sync when another tab changes the saved list.
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === SAVED_FOR_LATER_STORAGE_KEY ||
        event.key === null
      ) {
        setSavedItems(readSavedForLater());
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const saveForLater = (item: CartItem) => {
    // Persist the saved copy before removing the cart copy, so a failed write
    // cannot drop the item from both lists.
    updateSavedItems((current) => [
      { ...item, quantity: Math.max(1, item.quantity) },
      ...current.filter((saved) => saved.productId !== item.productId),
    ]);
    removeItem(item.productId);
  };

  const restoreSavedItem = (item: CartItem) => {
    addItem({ ...item, quantity: Math.max(1, item.quantity) });
    updateSavedItems((current) =>
      current.filter((saved) => saved.productId !== item.productId)
    );
  };

  const removeSavedItem = (productId: string) => {
    updateSavedItems((current) =>
      current.filter((saved) => saved.productId !== productId)
    );
  };

  // Focus the close button when drawer opens
  useEffect(() => {
    if (drawerOpen) {
      closeBtnRef.current?.focus();
    }
  }, [drawerOpen]);

  // Close on Escape
  useEffect(() => {
    if (!drawerOpen) return;
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !recoveryRequired) closeDrawer();
    };
    document.addEventListener("keydown", handle);
    return () => document.removeEventListener("keydown", handle);
  }, [drawerOpen, closeDrawer, recoveryRequired]);

  // Prevent body scroll when open
  useEffect(() => {
    if (drawerOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [drawerOpen]);

  if (!drawerOpen) return null;

  const { items, subtotalStroops, totalQuantity } = summary;

  return (
    <>
      {/* Backdrop */}
      <div
        ref={backdropRef}
        aria-hidden="true"
        onClick={() => { if (!recoveryRequired) closeDrawer(); }}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.4)",
          zIndex: 1000,
        }}
      />

      {/* Drawer panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        data-testid="cart-drawer"
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          bottom: 0,
          width: "min(100vw, 26rem)",
          background: "#fff",
          boxShadow: "-4px 0 24px rgba(0,0,0,0.12)",
          zIndex: 1001,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "1rem 1.25rem",
            borderBottom: "1px solid #e5e7eb",
          }}
        >
          <h2 style={{ margin: 0, fontSize: "1.125rem", fontWeight: 700 }}>
            Cart
            {totalQuantity > 0 && (
              <span
                aria-label={`${totalQuantity} items`}
                style={{
                  marginLeft: "0.5rem",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "1.5rem",
                  height: "1.5rem",
                  borderRadius: "9999px",
                  background: "#2563eb",
                  color: "#fff",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                }}
              >
                {totalQuantity}
              </span>
            )}
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Close cart"
            disabled={recoveryRequired}
            onClick={() => { if (!recoveryRequired) closeDrawer(); }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "2rem",
              height: "2rem",
              borderRadius: "0.375rem",
              border: "none",
              background: "transparent",
              cursor: "pointer",
              fontSize: "1.25rem",
              color: "#6b7280",
            }}
          >
            ✕
          </button>
        </div>

        {/* Item list or checkout flow */}
        <div
          style={{ flex: 1, overflowY: "auto", padding: "1rem 1.25rem" }}
        >
          {checkingOut ? (
            <MultiMerchantCheckout
              promoCode={coupon.applied ?? undefined}
              onRecoveryRequiredChange={setRecoveryRequired}
              signEscrow={signEscrow}
              refundEscrow={refundEscrow}
              treasuries={treasuries}
              onCancel={() => {
                setRecoveryRequired(false);
                setCheckingOut(false);
              }}
              onComplete={() => {
                setRecoveryRequired(false);
                setCheckingOut(false);
                closeDrawer();
              }}
            />
          ) : (
            <div role="list" aria-label="Cart items">
          {items.length === 0 ? (
            <div data-testid="cart-empty-state" style={{ paddingTop: "1.5rem" }}>
              <div style={{ textAlign: "center" }}>
                <p
                  style={{
                    color: "#111827",
                    fontWeight: 700,
                    fontSize: "1rem",
                    margin: "0 0 0.375rem",
                  }}
                >
                  Your cart is empty.
                </p>
                <p
                  style={{
                    color: "#6b7280",
                    fontSize: "0.8125rem",
                    margin: "0 0 1rem",
                  }}
                >
                  Find products from verified merchants on Stellar.
                </p>
                <Link
                  href="/store"
                  onClick={closeDrawer}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "0.625rem 1rem",
                    borderRadius: "0.5rem",
                    background: "#2563eb",
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: "0.875rem",
                    textDecoration: "none",
                  }}
                >
                  Browse Verified Merchants
                </Link>
              </div>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={cartItemKey(item)}
                role="listitem"
                data-testid={`cart-item-${cartItemKey(item)}`}
                style={{
                  display: "flex",
                  gap: "0.875rem",
                  paddingBottom: "1rem",
                  marginBottom: "1rem",
                  borderBottom: "1px solid #f3f4f6",
                }}
              >
                {/* Thumbnail */}
                {item.imageUrl && (
                  <div
                    style={{
                      width: "3.5rem",
                      height: "3.5rem",
                      position: "relative",
                      borderRadius: "0.5rem",
                      overflow: "hidden",
                      flexShrink: 0,
                    }}
                  >
                    <Image
                      src={item.imageUrl}
                      alt={item.title}
                      fill
                      sizes="3.5rem"
                      style={{ objectFit: "cover" }}
                    />
                  </div>
                )}

                <div style={{ flex: 1, minWidth: 0 }}>
                  <p
                    style={{
                      margin: "0 0 0.25rem",
                      fontWeight: 600,
                      fontSize: "0.875rem",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.title}
                  </p>
                  <p style={{ margin: "0 0 0.5rem", fontSize: "0.75rem", color: "#6b7280" }}>
                    {item.merchantName}
                  </p>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "0.5rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <QuantityControl item={item} />
                    <span style={{ fontSize: "0.875rem", fontWeight: 600, color: "#111827" }}>
                      <PriceDisplay stroops={BigInt(item.priceStroops) * BigInt(item.quantity)} />
                    </span>
                  </div>
                </div>

                {/* Save for later + Remove buttons */}
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-end",
                    gap: "0.375rem",
                    flexShrink: 0,
                  }}
                >
                  <button
                    type="button"
                    aria-label={`Remove ${item.title} from cart`}
                    onClick={() => removeItem(cartItemKey(item))}
                    style={{
                      background: "transparent",
                      border: "none",
                      cursor: "pointer",
                      color: "#9ca3af",
                      fontSize: "1rem",
                      padding: "0.125rem",
                      lineHeight: 1,
                    }}
                  >
                    ✕
                  </button>
                  <button
                    type="button"
                    aria-label={`Save ${item.title} for later`}
                    onClick={() => saveForLater(item)}
                    style={{
                      background: "transparent",
                      border: "none",
                      cursor: "pointer",
                      color: "#2563eb",
                      fontSize: "0.6875rem",
                      fontWeight: 600,
                      padding: 0,
                      textDecoration: "underline",
                      whiteSpace: "nowrap",
                    }}
                  >
                    Save for later
                  </button>
                </div>
              </div>
            ))
          )}
            {savedItems.length > 0 && (
              <section
                aria-label="Saved for later"
                style={{ marginTop: "1.75rem" }}
              >
                <h3
                  style={{
                    margin: "0 0 0.5rem",
                    fontSize: "0.8125rem",
                    fontWeight: 700,
                    color: "#374151",
                  }}
                >
                  Saved for later
                </h3>
                <ul
                  role="list"
                  aria-label="Saved for later items"
                  style={{ listStyle: "none", margin: 0, padding: 0 }}
                >
                  {savedItems.map((item) => (
                    <li
                      key={item.productId}
                      role="listitem"
                      data-testid={`saved-item-${item.productId}`}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "0.5rem",
                        padding: "0.625rem 0",
                        borderBottom: "1px solid #f3f4f6",
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <p
                          style={{
                            margin: "0 0 0.125rem",
                            fontSize: "0.8125rem",
                            fontWeight: 600,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {item.title}
                        </p>
                        <p
                          style={{
                            margin: 0,
                            fontSize: "0.75rem",
                            color: "#6b7280",
                          }}
                        >
                          {item.merchantName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => restoreSavedItem(item)}
                        aria-label={`Restore ${item.title} to cart`}
                        style={{
                          padding: "0.375rem 0.625rem",
                          borderRadius: "0.375rem",
                          border: "1px solid #2563eb",
                          background: "#eff6ff",
                          color: "#1d4ed8",
                          fontWeight: 600,
                          fontSize: "0.75rem",
                          cursor: "pointer",
                        }}
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSavedItem(item.productId)}
                        aria-label={`Remove ${item.title} from saved items`}
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "#9ca3af",
                          fontSize: "0.875rem",
                          cursor: "pointer",
                          padding: "0.125rem",
                          lineHeight: 1,
                        }}
                      >
                        ✕
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            </div>
          )}
        </div>

        {/* Footer — subtotal + actions */}
        {!checkingOut && items.length > 0 && (
          <div
            style={{
              padding: "1rem 1.25rem",
              borderTop: "1px solid #e5e7eb",
              display: "flex",
              flexDirection: "column",
              gap: "0.75rem",
            }}
          >
            <CartPromoCode coupon={coupon} />
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span style={{ fontWeight: 600, fontSize: "0.9375rem" }}>Subtotal</span>
              <span
                data-testid="cart-subtotal"
                style={{ fontWeight: 700, fontSize: "1rem" }}
              >
                {formatPromoStroops(
                  (
                    BigInt(subtotalStroops) -
                    BigInt(coupon.applied?.discount.appliedDiscountStroops ?? "0")
                  ).toString()
                )}
              </span>
            </div>

            <p style={{ margin: 0, fontSize: "0.75rem", color: "#6b7280" }}>
              Funds are held in escrow until delivery is confirmed.
            </p>

            <button
              type="button"
              onClick={clearCart}
              style={{
                background: "transparent",
                border: "none",
                color: "#dc2626",
                fontSize: "0.8125rem",
                cursor: "pointer",
                padding: 0,
                textAlign: "left",
              }}
            >
              Clear cart
            </button>

            <button
              type="button"
              onClick={() => {
                if (canCheckout) setCheckingOut(true);
              }}
              disabled={coupon.pending || !canCheckout}
              data-testid="proceed-to-checkout"
              style={{
                padding: "0.625rem 1rem",
                borderRadius: "0.5rem",
                border: "none",
                background: "#2563eb",
                color: "#fff",
                fontWeight: 700,
                fontSize: "0.9375rem",
                cursor: "pointer",
              }}
            >
              Proceed to checkout
            </button>
          </div>
        )}
      </div>
      {drawerOpen && <CartConflictModal />}
    </>
  );
}
