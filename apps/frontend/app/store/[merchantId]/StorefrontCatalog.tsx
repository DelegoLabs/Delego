"use client";

/**
 * Buyer-facing product catalog for a single merchant storefront.
 * Supports search filtering and adding products to the global cart (#917).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { formatAmount, PolicyAccordion } from "@delegolabs/ui";
import type { MerchantPolicyInfo } from "@delegolabs/types";
import { StockDepletionPanel } from "../../../components/storefront/StockDepletionPanel";
import { ImageLightboxModal } from "../../../components/storefront/ImageLightboxModal";
import { ProductQuestions } from "../../../components/storefront/ProductQuestions";
import { DeliveryEstimateBadge } from "../../../components/storefront/DeliveryEstimateBadge";
import {
  DEFAULT_MERCHANT_DELIVERY_SETTINGS,
  DEFAULT_MERCHANT_POLICY,
  filterStoreProducts,
  type MerchantDeliverySettings,
  type MerchantProduct,
} from "../../../lib/storefront";
import {
  availableToSell,
  canAddToCart,
  fetchStockDepletion,
  type StockDepletionInfo,
} from "../../../lib/stockDepletion";
import { useCart } from "../../../hooks/useCart";
import type { CartItem } from "../../../lib/cart";
import { useInfiniteScroll } from "../../../hooks/useInfiniteScroll";
import { useCatalogFilters } from "../../../hooks/useCatalogFilters";
import {
  CatalogFilterSidebar,
  MobileCatalogFilterDrawer,
} from "../../../components/filters/CatalogFilterSidebar";
import {
  hasActiveFilters,
  productMatchesFilters,
  type CatalogFilterState,
} from "../../../lib/catalogFilters";
import { ProductQuickView } from "../../../components/storefront/ProductQuickView";
import type { ProductVariant } from "../../../lib/variantMatrix";
import {
  getWishlistItems,
  removeWishlistItem,
  saveWishlistItem,
  type WishlistItem,
} from "../../../lib/wishlist";

const CATALOG_PAGE_SIZE = 12;

interface SavedCatalogPosition {
  displayedCount: number;
  scrollY: number;
}

function catalogScrollKey(merchantId: string): string {
  return `delego:storefront-catalog:${merchantId}`;
}

function readSavedPosition(key: string): SavedCatalogPosition | null {
  try {
    const value = window.sessionStorage.getItem(key);
    if (!value) return null;
    const parsed = JSON.parse(value) as Partial<SavedCatalogPosition>;
    return Number.isFinite(parsed.displayedCount) &&
      Number.isFinite(parsed.scrollY)
      ? {
          displayedCount: Math.max(0, parsed.displayedCount!),
          scrollY: Math.max(0, parsed.scrollY!),
        }
      : null;
  } catch {
    return null;
  }
}

function formatPrice(priceStroops: string): string {
  if (!/^\d+$/.test(priceStroops)) return priceStroops;
  try {
    const formatted = formatAmount(BigInt(priceStroops));
    return `${formatted.value} ${formatted.symbol}`.trim();
  } catch {
    return priceStroops;
  }
}

interface StorefrontCatalogProps {
  products: MerchantProduct[];
  /** Passed down from StorePage so cart items know which merchant they belong to. */
  merchantId: string;
  merchantName: string;
  payoutAddress: string;
  merchantPolicy?: MerchantPolicyInfo;
  deliveryEstimate?: MerchantDeliverySettings;
  referenceDate?: string;
}

export function StorefrontCatalog({
  products,
  merchantId,
  merchantName,
  payoutAddress,
  merchantPolicy,
  deliveryEstimate,
  referenceDate,
}: StorefrontCatalogProps) {
  const [query, setQuery] = useState("");
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const { filters, setFilters, resetFilters } = useCatalogFilters();
  const storefrontFilters = useMemo<CatalogFilterState>(
    () => ({ ...filters, categories: [], minRating: undefined }),
    [filters]
  );
  const filtersActive = hasActiveFilters(storefrontFilters);
  const [displayedCount, setDisplayedCount] = useState(CATALOG_PAGE_SIZE);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [paginationError, setPaginationError] = useState<string | null>(null);
  const [liveStock, setLiveStock] = useState<
    Record<string, StockDepletionInfo>
  >({});
  const [resolvedStock, setResolvedStock] = useState<Record<string, boolean>>(
    {}
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [quickViewId, setQuickViewId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{
    images: string[];
    index: number;
  } | null>(null);
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([]);
  const [wishlistLoaded, setWishlistLoaded] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [wishlistError, setWishlistError] = useState<string | null>(null);
  const [busyWishlistProductIds, setBusyWishlistProductIds] = useState<
    Set<string>
  >(() => new Set());
  const wishlistTriggerRef = useRef<HTMLButtonElement>(null);
  const wishlistCloseButtonRef = useRef<HTMLButtonElement>(null);
  const wishlistDialogRef = useRef<HTMLElement>(null);
  const { addItem, openDrawer, summary } = useCart();
  const uniqueProducts = useMemo(
    () =>
      Array.from(
        new Map(products.map((product) => [product.id, product])).values()
      ),
    [products]
  );
  const productKey = uniqueProducts.map((product) => product.id).join("\n");
  const scrollKey = useMemo(() => catalogScrollKey(merchantId), [merchantId]);
  const savedPosition = useRef<SavedCatalogPosition | null>(null);
  const restoredPosition = useRef(false);
  const closeWishlistDrawer = useCallback(() => {
    setWishlistOpen(false);
    wishlistTriggerRef.current?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;
    getWishlistItems()
      .then((items) => {
        if (cancelled) return;
        setWishlistItems(items);
        setWishlistLoaded(true);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setWishlistError(
          error instanceof Error ? error.message : "Could not load saved items."
        );
        setWishlistLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!wishlistOpen) return;
    wishlistCloseButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeWishlistDrawer();
        return;
      }
      if (event.key !== "Tab") return;

      const dialog = wishlistDialogRef.current;
      const focusable = dialog?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable?.length) {
        event.preventDefault();
        wishlistCloseButtonRef.current?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [closeWishlistDrawer, wishlistOpen]);

  useEffect(() => {
    let cancelled = false;
    const ids = productKey ? productKey.split("\n") : [];
    setResolvedStock({});
    async function tick() {
      const updates = await Promise.all(
        ids.map(
          async (id) => [id, await fetchStockDepletion(merchantId, id)] as const
        )
      );
      if (cancelled) return;
      setLiveStock((prev) => {
        const next = { ...prev };
        for (const [id, stock] of updates) {
          if (stock) next[id] = stock;
        }
        return next;
      });
      setResolvedStock((prev) => {
        const next = { ...prev };
        for (const id of ids) next[id] = true;
        return next;
      });
    }
    void tick();
    const timer = window.setInterval(() => void tick(), 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [merchantId, productKey]);

  function stockFor(product: MerchantProduct): StockDepletionInfo | null {
    return liveStock[product.id] ?? product.stock ?? null;
  }

  const stockQuantities = useMemo(() => {
    const quantities = new Map<string, number>();
    for (const product of uniqueProducts) {
      const stock = liveStock[product.id] ?? product.stock;
      quantities.set(product.id, stock ? availableToSell(stock) : 99);
    }
    return quantities;
  }, [uniqueProducts, liveStock]);

  const priceBounds = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const product of uniqueProducts) {
      const price = Number(product.priceStroops);
      if (!Number.isFinite(price) || price < 0) continue;
      if (price < min) min = price;
      if (price > max) max = price;
    }
    return Number.isFinite(min) && Number.isFinite(max)
      ? { min, max }
      : undefined;
  }, [uniqueProducts]);

  const visible = useMemo(
    () =>
      filterStoreProducts(uniqueProducts, query).filter((product) =>
        productMatchesFilters(
          {
            priceStroops: product.priceStroops,
            stockQuantity: stockQuantities.get(product.id) ?? 99,
          },
          storefrontFilters
        )
      ),
    [uniqueProducts, query, stockQuantities, storefrontFilters]
  );

  const displayedProducts = visible.slice(0, displayedCount);
  const hasMore = displayedCount < visible.length;

  useEffect(() => {
    restoredPosition.current = false;
    savedPosition.current = readSavedPosition(scrollKey);
    setDisplayedCount(
      Math.max(
        CATALOG_PAGE_SIZE,
        savedPosition.current?.displayedCount ?? CATALOG_PAGE_SIZE
      )
    );
  }, [scrollKey]);

  useEffect(() => {
    // A changed search is a new catalog session; don't restore an old position.
    if (!query && !filtersActive) return;
    restoredPosition.current = true;
    savedPosition.current = null;
    setDisplayedCount(CATALOG_PAGE_SIZE);
    setPaginationError(null);
    try {
      window.sessionStorage.removeItem(scrollKey);
    } catch {
      // Storage can be unavailable in privacy-restricted browsers.
    }
  }, [query, filtersActive, scrollKey]);

  useEffect(() => {
    const saved = savedPosition.current;
    if (
      !saved ||
      restoredPosition.current ||
      displayedProducts.length < Math.min(saved.displayedCount, visible.length)
    ) {
      return;
    }
    const restore = () =>
      window.scrollTo({ top: saved.scrollY, behavior: "auto" });
    const frame =
      window.requestAnimationFrame?.(restore) ?? window.setTimeout(restore, 0);
    restoredPosition.current = true;
    return () => {
      if (window.cancelAnimationFrame) window.cancelAnimationFrame(frame);
      else window.clearTimeout(frame);
    };
  }, [displayedProducts.length, visible.length]);

  useEffect(() => {
    return () => {
      // Save only the unfiltered catalog. A filter change intentionally starts
      // a fresh browsing session rather than restoring a stale scroll offset.
      if (query || filtersActive) return;
      try {
        window.sessionStorage.setItem(
          scrollKey,
          JSON.stringify({ displayedCount, scrollY: window.scrollY })
        );
      } catch {
        // Storage can be unavailable in privacy-restricted browsers.
      }
    };
  }, [displayedCount, query, filtersActive, scrollKey]);

  const loadMore = useCallback(async () => {
    if (isLoadingMore || !hasMore) return;
    setPaginationError(null);
    setIsLoadingMore(true);
    try {
      // The public storefront API currently returns its complete active
      // catalog in the server-rendered response. Reveal its next local page
      // here without inventing an unsupported pagination endpoint. Yield once
      // so assistive technology and the inline skeleton can announce loading.
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      setDisplayedCount((count) =>
        Math.min(count + CATALOG_PAGE_SIZE, visible.length)
      );
    } catch (error) {
      setPaginationError(
        error instanceof Error ? error.message : "Could not load more products."
      );
    } finally {
      setIsLoadingMore(false);
    }
  }, [hasMore, isLoadingMore, visible.length]);

  const sentinelRef = useInfiniteScroll({
    hasMore,
    isLoading: isLoadingMore,
    onLoadMore: loadMore,
    disabled: Boolean(paginationError),
  });

  function cartItemFor(product: MerchantProduct, variant?: ProductVariant): CartItem | null {
    if (variant && (!product.variants?.includes(variant) || variant.stockCount <= 0)) return null;
    const stock = stockFor(product);
    if (stock && !canAddToCart(stock)) return null;
    const available = stock ? availableToSell(stock) : 99;
    const productMaxStock = !stock
      ? 99
      : available > 0
        ? available
        : stock.allowBackorder
          ? 99
          : 0;
    const maxStock = variant ? Math.min(productMaxStock, variant.stockCount) : productMaxStock;
    if (maxStock <= 0) return null;
    return {
      productId: product.id,
      merchantId,
      merchantName,
      payoutAddress,
      title: variant ? `${product.name} (${Object.values(variant.attributes).join(" / ") || variant.sku})` : product.name,
      ...(variant ? { variantSku: variant.sku } : {}),
      priceStroops: variant?.priceStroops ?? product.priceStroops,
      assetCode: product.assetCode,
      quantity: 1,
      maxStock,
    };
  }

  function handleAddToCart(
    product: MerchantProduct,
    variantOrShowCart?: ProductVariant | boolean,
    showCartArg = true
  ): boolean {
    const variant = typeof variantOrShowCart === "boolean" ? undefined : variantOrShowCart;
    const showCart = typeof variantOrShowCart === "boolean" ? variantOrShowCart : showCartArg;
    if (product.variants?.length && !variant) {
      setQuickViewId(product.id);
      return false;
    }
    const item = cartItemFor(product, variant);
    if (!item) return false;
    addItem(item);
    setQuickViewId(null);
    if (showCart) openDrawer();
    return true;
  }

  async function handleWishlistToggle(product: MerchantProduct) {
    if (!wishlistLoaded || busyWishlistProductIds.has(product.id)) return;
    const isSaved = wishlistItems.some(
      (item) => item.merchantId === merchantId && item.productId === product.id
    );
    setWishlistError(null);
    setBusyWishlistProductIds((current) => new Set(current).add(product.id));
    try {
      if (isSaved) {
        await removeWishlistItem(merchantId, product.id);
        setWishlistItems((items) =>
          items.filter(
            (item) =>
              item.merchantId !== merchantId || item.productId !== product.id
          )
        );
      } else {
        const item: WishlistItem = {
          merchantId,
          merchantName,
          payoutAddress,
          productId: product.id,
          title: product.name,
          priceStroops: product.priceStroops,
          ...(product.assetCode ? { assetCode: product.assetCode } : {}),
          ...(product.images?.[0] ? { imageUrl: product.images[0] } : {}),
          savedAt: Date.now(),
        };
        await saveWishlistItem(item);
        setWishlistItems((items) => [
          item,
          ...items.filter(
            (saved) =>
              saved.merchantId !== merchantId || saved.productId !== product.id
          ),
        ]);
      }
    } catch (error) {
      setWishlistError(
        error instanceof Error ? error.message : "Could not update saved items."
      );
    } finally {
      setBusyWishlistProductIds((current) => {
        const next = new Set(current);
        next.delete(product.id);
        return next;
      });
    }
  }

  async function handleMoveWishlistItemToCart(item: WishlistItem) {
    if (busyWishlistProductIds.has(item.productId)) return;
    const product = uniqueProducts.find(
      (candidate) => candidate.id === item.productId
    );
    const cartItem = product ? cartItemFor(product) : null;
    if (!cartItem) return;

    setWishlistError(null);
    setBusyWishlistProductIds((current) =>
      new Set(current).add(item.productId)
    );
    try {
      await removeWishlistItem(item.merchantId, item.productId);
      setWishlistItems((items) =>
        items.filter(
          (saved) =>
            saved.merchantId !== item.merchantId ||
            saved.productId !== item.productId
        )
      );
      addItem(cartItem);
      setWishlistOpen(false);
      openDrawer();
    } catch (error) {
      setWishlistError(
        error instanceof Error
          ? error.message
          : "Could not move this item to the cart."
      );
    } finally {
      setBusyWishlistProductIds((current) => {
        const next = new Set(current);
        next.delete(item.productId);
        return next;
      });
    }
  }

  async function handleRemoveWishlistItem(item: WishlistItem) {
    if (busyWishlistProductIds.has(item.productId)) return;
    setWishlistError(null);
    setBusyWishlistProductIds((current) =>
      new Set(current).add(item.productId)
    );
    try {
      await removeWishlistItem(item.merchantId, item.productId);
      setWishlistItems((items) =>
        items.filter(
          (saved) =>
            saved.merchantId !== item.merchantId ||
            saved.productId !== item.productId
        )
      );
    } catch (error) {
      setWishlistError(
        error instanceof Error ? error.message : "Could not remove this item."
      );
    } finally {
      setBusyWishlistProductIds((current) => {
        const next = new Set(current);
        next.delete(item.productId);
        return next;
      });
    }
  }

  const cartCount = summary.totalQuantity;
  const merchantWishlistItems = wishlistItems.filter(
    (item) => item.merchantId === merchantId
  );
  const policy = merchantPolicy ?? DEFAULT_MERCHANT_POLICY;
  const quickViewProduct = uniqueProducts.find((product) => product.id === quickViewId);

  return (
    <div className="catalog-layout">
      <CatalogFilterSidebar
        filters={storefrontFilters}
        categories={[]}
        onChange={setFilters}
        onReset={resetFilters}
        priceBounds={priceBounds}
        showRating={false}
      />
      {filterDrawerOpen && (
        <MobileCatalogFilterDrawer
          open
          onClose={() => setFilterDrawerOpen(false)}
          filters={storefrontFilters}
          categories={[]}
          onChange={setFilters}
          onReset={resetFilters}
          priceBounds={priceBounds}
          showRating={false}
        />
      )}
      <section
        className="catalog-products"
        style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}
      >
      {/* Search + cart icon row */}
      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            gap: "0.25rem",
          }}
        >
          <label htmlFor="store-product-search" style={{ fontWeight: 500 }}>
            Search products
          </label>
          <input
            id="store-product-search"
            type="search"
            className="order-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search this store"
          />
        </div>

        <button
          type="button"
          className="catalog-filter-mobile-trigger"
          onClick={() => setFilterDrawerOpen(true)}
        >
          Filters{filtersActive ? " (active)" : ""}
        </button>

        <button
          ref={wishlistTriggerRef}
          type="button"
          aria-label={`Open saved items — ${merchantWishlistItems.length} saved`}
          onClick={() => setWishlistOpen(true)}
          disabled={!wishlistLoaded}
          data-testid="wishlist-open-btn"
          style={{
            position: "relative",
            marginTop: "1.5rem",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            minWidth: "2.75rem",
            height: "2.75rem",
            padding: "0 0.5rem",
            borderRadius: "0.625rem",
            border: "1px solid #d1d5db",
            background: "#f9fafb",
            cursor: wishlistLoaded ? "pointer" : "not-allowed",
            flexShrink: 0,
          }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
          </svg>
          {merchantWishlistItems.length > 0 && (
            <span
              aria-hidden="true"
              style={{
                position: "absolute",
                top: "-0.375rem",
                right: "-0.375rem",
                minWidth: "1.25rem",
                height: "1.25rem",
                padding: "0 0.25rem",
                borderRadius: "9999px",
                background: "#be123c",
                color: "#fff",
                fontSize: "0.6875rem",
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {merchantWishlistItems.length}
            </span>
          )}
        </button>

        {/* Cart badge button */}
        <button
          type="button"
          aria-label={
            cartCount > 0 ? `Open cart — ${cartCount} items` : "Open cart"
          }
          onClick={openDrawer}
          data-testid="cart-open-btn"
          className="storefront-cart-button focus-visible-ring"
          style={{
            position: "relative",
            marginTop: "1.5rem",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: "2.75rem",
            height: "2.75rem",
            borderRadius: "0.625rem",
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          {/* Cart SVG icon */}
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="9" cy="21" r="1" />
            <circle cx="20" cy="21" r="1" />
            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
          </svg>
          {cartCount > 0 && (
            <span
              aria-hidden="true"
              className="storefront-cart-badge"
              style={{
                position: "absolute",
                top: "-0.375rem",
                right: "-0.375rem",
                minWidth: "1.25rem",
                height: "1.25rem",
                padding: "0 0.25rem",
                borderRadius: "9999px",
                fontSize: "0.6875rem",
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {cartCount}
            </span>
          )}
        </button>
      </div>
      {wishlistError && !wishlistOpen && <p role="alert">{wishlistError}</p>}

      {uniqueProducts.length === 0 && <p>This store has no active products.</p>}
      {uniqueProducts.length > 0 && visible.length === 0 && (
        <p>No products match that search.</p>
      )}

      <ul
        style={{
          listStyle: "none",
          margin: 0,
          padding: 0,
          display: "grid",
          gap: "0.75rem",
        }}
      >
        {displayedProducts.map((product) => {
          const stock = stockFor(product);
          const blocked = stock ? !canAddToCart(stock) : false;
          const isSaved = merchantWishlistItems.some(
            (item) => item.productId === product.id
          );
          const delivery =
            product.deliveryEstimate ??
            deliveryEstimate ??
            DEFAULT_MERCHANT_DELIVERY_SETTINGS;
          return (
            <li
              key={product.id}
              className="card"
              style={{
                padding: "0.875rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.5rem",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "0.5rem",
                }}
              >
                <h2 style={{ margin: 0, fontSize: "1rem" }}>{product.name}</h2>
                <button
                  type="button"
                  aria-label={
                    isSaved
                      ? `Remove ${product.name} from saved items`
                      : `Save ${product.name} for later`
                  }
                  aria-pressed={isSaved}
                  disabled={
                    !wishlistLoaded || busyWishlistProductIds.has(product.id)
                  }
                  onClick={() => void handleWishlistToggle(product)}
                  data-testid={`wishlist-toggle-${product.id}`}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: "2.5rem",
                    height: "2.5rem",
                    border: "1px solid #d1d5db",
                    borderRadius: "9999px",
                    background: "#fff",
                    color: isSaved ? "#be123c" : "#6b7280",
                    cursor: wishlistLoaded ? "pointer" : "not-allowed",
                    flexShrink: 0,
                  }}
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill={isSaved ? "currentColor" : "none"}
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
                  </svg>
                </button>
              </div>
              {product.images && product.images.length > 0 && (
                <div
                  aria-label={`${product.name} images`}
                  style={{ display: "flex", gap: "0.5rem", overflowX: "auto" }}
                >
                  {product.images.map((image, index) => (
                    <button
                      key={image}
                      type="button"
                      aria-label={`View ${product.name} image ${index + 1}`}
                      onClick={() =>
                        setLightbox({ images: product.images!, index })
                      }
                      className="storefront-product-image-button"
                      style={{
                        flex: "0 0 auto",
                        padding: 0,
                        borderRadius: "0.5rem",
                        cursor: "zoom-in",
                        overflow: "hidden",
                        width: "6rem",
                        height: "6rem",
                        position: "relative",
                      }}
                    >
                      <Image
                        src={image}
                        alt={`${product.name} ${index + 1}`}
                        fill
                        sizes="6rem"
                        style={{ objectFit: "cover" }}
                      />
                    </button>
                  ))}
                </div>
              )}
              <StockDepletionPanel
                merchantId={merchantId}
                stock={stock}
                loading={!product.stock && !resolvedStock[product.id]}
                mode="card"
              />
              {product.description && (
                <p
                  className="storefront-product-description"
                  style={{ margin: 0, fontSize: "0.875rem" }}
                >
                  {product.description}
                </p>
              )}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "0.5rem",
                  flexWrap: "wrap",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.25rem",
                  }}
                >
                  <p style={{ margin: 0, fontWeight: 600 }}>
                    {formatPrice(product.priceStroops)}
                  </p>
                  <DeliveryEstimateBadge
                    compact
                    handlingDays={delivery.handlingDays}
                    transitDaysMin={delivery.transitDaysMin}
                    transitDaysMax={delivery.transitDaysMax}
                    baseDate={referenceDate}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleAddToCart(product)}
                  disabled={blocked}
                  data-testid={`add-to-cart-${product.id}`}
                  className="storefront-add-to-cart focus-visible-ring"
                  style={{
                    padding: "0.4375rem 0.875rem",
                    borderRadius: "0.5rem",
                    border: "none",
                    fontWeight: 600,
                    fontSize: "0.8125rem",
                    cursor: blocked ? "not-allowed" : "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {product.variants?.length ? "Choose options" : "Add to cart"}
                </button>
              </div>
              <button type="button" aria-haspopup="dialog"
                aria-label={`Quick view ${product.name}`}
                onClick={() => setQuickViewId(product.id)}>Quick View</button>
              <button
                type="button"
                aria-expanded={expandedId === product.id}
                onClick={() =>
                  setExpandedId((current) =>
                    current === product.id ? null : product.id
                  )
                }
                className="storefront-details-toggle"
                style={{
                  alignSelf: "flex-start",
                  background: "none",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  fontSize: "0.75rem",
                }}
              >
                {expandedId === product.id ? "Hide details" : "View details"}
              </button>
              {expandedId === product.id && (
                <>
                  {stock && (
                    <StockDepletionPanel
                      merchantId={merchantId}
                      stock={stock}
                      mode="detail"
                    />
                  )}
                  <DeliveryEstimateBadge
                    handlingDays={delivery.handlingDays}
                    transitDaysMin={delivery.transitDaysMin}
                    transitDaysMax={delivery.transitDaysMax}
                    expressTransitDaysMin={delivery.expressTransitDaysMin}
                    expressTransitDaysMax={delivery.expressTransitDaysMax}
                    showExpress={
                      delivery.expressAvailable ??
                      (delivery.expressTransitDaysMin !== undefined ||
                        delivery.expressTransitDaysMax !== undefined)
                    }
                    baseDate={referenceDate}
                  />
                  <ProductQuestions
                    productId={product.id}
                    productName={product.name}
                    merchantAddress={payoutAddress}
                  />
                </>
              )}
            </li>
          );
        })}
      </ul>

      {hasMore && (
        <div
          ref={sentinelRef}
          aria-live="polite"
          aria-busy={isLoadingMore}
          style={{ minHeight: "1px" }}
          data-testid="storefront-load-more-sentinel"
        >
          {isLoadingMore && (
            <ul
              aria-label="Loading more products"
              style={{
                listStyle: "none",
                margin: "0.75rem 0 0",
                padding: 0,
                display: "grid",
                gap: "0.75rem",
              }}
            >
              <li
                className="card storefront-skeleton"
                aria-hidden="true"
                style={{
                  minHeight: "10rem",
                  padding: "0.875rem",
                  backgroundSize: "400% 100%",
                }}
              />
            </ul>
          )}
        </div>
      )}

      {paginationError && (
        <div role="alert">
          <p>{paginationError}</p>
          <button type="button" onClick={() => void loadMore()}>
            Try again
          </button>
        </div>
      )}

      {wishlistOpen && (
        <>
          <button
            type="button"
            aria-label="Close saved items"
            onClick={closeWishlistDrawer}
            style={{
              position: "fixed",
              inset: 0,
              border: "none",
              background: "rgba(0,0,0,0.4)",
              zIndex: 1000,
            }}
          />
          <section
            ref={wishlistDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="wishlist-drawer-heading"
            data-testid="wishlist-drawer"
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
            <header
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "1rem 1.25rem",
                borderBottom: "1px solid #e5e7eb",
              }}
            >
              <h2
                id="wishlist-drawer-heading"
                style={{ margin: 0, fontSize: "1.125rem", fontWeight: 700 }}
              >
                Saved for later
              </h2>
              <button
                ref={wishlistCloseButtonRef}
                type="button"
                aria-label="Close saved items"
                onClick={closeWishlistDrawer}
                style={{
                  width: "2rem",
                  height: "2rem",
                  border: "none",
                  background: "transparent",
                  cursor: "pointer",
                  fontSize: "1.25rem",
                }}
              >
                ✕
              </button>
            </header>
            {wishlistError && (
              <p role="alert" style={{ margin: "0.75rem 1.25rem 0" }}>
                {wishlistError}
              </p>
            )}
            <div
              style={{ flex: 1, overflowY: "auto", padding: "1rem 1.25rem" }}
            >
              {merchantWishlistItems.length === 0 ? (
                <p>Your saved items will appear here.</p>
              ) : (
                <ul
                  aria-label="Saved items"
                  style={{
                    listStyle: "none",
                    margin: 0,
                    padding: 0,
                    display: "grid",
                    gap: "0.75rem",
                  }}
                >
                  {merchantWishlistItems.map((item) => {
                    const product = uniqueProducts.find(
                      (candidate) => candidate.id === item.productId
                    );
                    const stock = product ? stockFor(product) : null;
                    const blocked =
                      !product || Boolean(stock && !canAddToCart(stock));
                    const busy = busyWishlistProductIds.has(item.productId);
                    return (
                      <li
                        key={`${item.merchantId}:${item.productId}`}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.75rem",
                          paddingBottom: "0.75rem",
                          borderBottom: "1px solid #e5e7eb",
                        }}
                      >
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
                              alt=""
                              fill
                              sizes="3.5rem"
                              style={{ objectFit: "cover" }}
                            />
                          </div>
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ margin: 0, fontWeight: 600 }}>
                            {item.title}
                          </p>
                          <p style={{ margin: 0, fontSize: "0.875rem" }}>
                            {formatPrice(item.priceStroops)}
                          </p>
                          {!product && (
                            <p style={{ margin: 0, color: "#b91c1c" }}>
                              This product is no longer available.
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={blocked || busy}
                          onClick={() =>
                            void handleMoveWishlistItemToCart(item)
                          }
                          aria-label={`Move ${item.title} to cart`}
                          style={{
                            padding: "0.4375rem 0.625rem",
                            border: "none",
                            borderRadius: "0.5rem",
                            background: blocked ? "#d1d5db" : "#2563eb",
                            color: "#fff",
                            fontWeight: 600,
                            cursor: blocked || busy ? "not-allowed" : "pointer",
                            whiteSpace: "nowrap",
                          }}
                        >
                          Add to cart
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRemoveWishlistItem(item)}
                          aria-label={`Remove ${item.title} from saved items`}
                          style={{
                            background: "transparent",
                            border: "none",
                            color: "#6b7280",
                            cursor: busy ? "not-allowed" : "pointer",
                          }}
                        >
                          Remove
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        </>
      )}

      {uniqueProducts.length > 0 &&
        visible.length > 0 &&
        !hasMore &&
        !isLoadingMore && (
          <p role="status">You&apos;ve reached the end of this catalog.</p>
        )}

      {/* Shipping, returns and escrow terms shown before checkout (#1104). */}
      <div data-testid="storefront-policy">
        <PolicyAccordion
          policy={policy}
          merchantName={merchantName}
          headingLevel={2}
          ariaLabel={`${merchantName} store policies`}
        />
      </div>
      {quickViewProduct && <ProductQuickView
        key={`${merchantId}:${quickViewProduct.id}`}
        product={quickViewProduct}
        merchantAddress={payoutAddress}
        delivery={quickViewProduct.deliveryEstimate ?? deliveryEstimate ?? DEFAULT_MERCHANT_DELIVERY_SETTINGS}
        referenceDate={referenceDate}
        blocked={Boolean(stockFor(quickViewProduct) && !canAddToCart(stockFor(quickViewProduct)!))}
        onClose={() => setQuickViewId(null)}
        onAdd={(variant) => handleAddToCart(quickViewProduct, variant)}
      />}
      <ImageLightboxModal
        images={lightbox?.images ?? []}
        initialIndex={lightbox?.index ?? 0}
        isOpen={lightbox !== null}
        onClose={() => setLightbox(null)}
      />
      </section>
    </div>
  );
}
