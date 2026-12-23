"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { formatAmount } from "@delegolabs/ui";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import type {
  MerchantDeliverySettings,
  MerchantProduct,
} from "../../lib/storefront";
import type { ProductVariant } from "../../lib/variantMatrix";
import { DeliveryEstimateBadge } from "./DeliveryEstimateBadge";
import { ProductQuestions } from "./ProductQuestions";

interface ProductQuickViewProps {
  product: MerchantProduct;
  merchantAddress: string;
  delivery: MerchantDeliverySettings;
  referenceDate?: string;
  blocked: boolean;
  onClose: () => void;
  onAdd: (variant?: ProductVariant) => void;
}

export function ProductQuickView({
  product,
  merchantAddress,
  delivery,
  referenceDate,
  blocked,
  onClose,
  onAdd,
}: ProductQuickViewProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const variantId = useId();
  const [imageIndex, setImageIndex] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);
  const [sku, setSku] = useState("");
  const variants = product.variants ?? [];
  const variant = variants.find((v) => v.sku === sku);
  const needsVariant = variants.length > 0;
  const unavailable =
    blocked || (needsVariant && (!variant || variant.stockCount <= 0));
  const images = product.images ?? [];
  const price = variant?.priceStroops ?? product.priceStroops;
  let displayPrice = price;
  try {
    const amount = formatAmount(BigInt(price));
    displayPrice =
      `${amount.value} ${product.assetCode ?? amount.symbol}`.trim();
  } catch {
    /* Preserve the catalog's display value for malformed prices. */
  }

  useFocusTrap({
    containerRef: dialogRef,
    isActive: true,
    initialFocusRef: closeRef,
    onEscape: onClose,
  });
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return (
    <div
      className="quick-view-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="quick-view-dialog"
      >
        <header>
          <h2 id={titleId}>{product.name}</h2>
          <button
            type="button"
            ref={closeRef}
            onClick={onClose}
            aria-label="Close quick view"
          >
            Close
          </button>
        </header>
        <div className="quick-view-content">
          <div>
            <div className="quick-view-image">
              {!images.length ? (
                <p>No product images are available.</p>
              ) : imageFailed ? (
                <p role="status">This image could not be loaded.</p>
              ) : (
                <Image
                  src={images[imageIndex]}
                  alt={`${product.name} image ${imageIndex + 1}`}
                  fill
                  sizes="(max-width: 640px) 90vw, 400px"
                  style={{ objectFit: "contain" }}
                  onError={() => setImageFailed(true)}
                />
              )}
            </div>
            {images.length > 1 && (
              <div
                className="quick-view-thumbnails"
                aria-label="Product gallery"
              >
                {images.map((image, index) => (
                  <button
                    type="button"
                    key={`${image}-${index}`}
                    aria-label={`Show image ${index + 1}`}
                    aria-pressed={imageIndex === index}
                    onClick={() => {
                      setImageIndex(index);
                      setImageFailed(false);
                    }}
                  >
                    <Image
                      src={image}
                      alt=""
                      width={60}
                      height={60}
                      style={{ objectFit: "cover" }}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="quick-view-details">
            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {product.description}
            </p>
            {needsVariant && (
              <div>
                <label htmlFor={variantId}>Variant</label>
                <select
                  id={variantId}
                  value={sku}
                  onChange={(event) => setSku(event.target.value)}
                >
                  <option value="">Choose a variant</option>
                  {variants.map((v) => (
                    <option
                      key={v.sku}
                      value={v.sku}
                      disabled={v.stockCount <= 0}
                    >
                      {Object.entries(v.attributes)
                        .map(([name, value]) => `${name}: ${value}`)
                        .join(" / ") || v.sku}
                      {v.stockCount <= 0 ? " — Out of stock" : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <p aria-live="polite">{displayPrice}</p>
            <DeliveryEstimateBadge
              {...delivery}
              showExpress={
                delivery.expressAvailable ??
                (delivery.expressTransitDaysMin !== undefined ||
                  delivery.expressTransitDaysMax !== undefined)
              }
              baseDate={referenceDate}
            />
            {blocked && (
              <p role="status">This product is currently unavailable.</p>
            )}
            <button
              type="button"
              disabled={unavailable}
              onClick={() => onAdd(variant)}
            >
              Add to cart
            </button>
          </div>
        </div>
        <ProductQuestions
          productId={product.id}
          productName={product.name}
          merchantAddress={merchantAddress}
        />
      </div>
      <style>{`
        .quick-view-overlay { position:fixed; inset:0; z-index:1000; display:grid; place-items:center; padding:1rem; background:rgb(0 0 0 / 60%); }
        .quick-view-dialog { box-sizing:border-box; width:min(100%, 56rem); max-height:90dvh; overflow:auto; padding:1.25rem; border-radius:.75rem; background:var(--color-bg-primary, #fff); color:var(--color-fg-primary, #111827); }
        .quick-view-dialog header { display:flex; justify-content:space-between; align-items:center; gap:1rem; }
        .quick-view-dialog h2 { margin:0; overflow-wrap:anywhere; }
        .quick-view-content { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr); gap:1.5rem; margin:1.25rem 0; }
        .quick-view-image { position:relative; min-height:16rem; display:grid; place-items:center; }
        .quick-view-thumbnails { display:flex; gap:.5rem; overflow-x:auto; margin-top:.75rem; }
        .quick-view-details { display:flex; flex-direction:column; gap:.75rem; }
        .quick-view-dialog button, .quick-view-dialog select { font:inherit; padding:.5rem .75rem; border:1px solid var(--color-border, #d1d5db); border-radius:.375rem; background:var(--color-bg-secondary, #f9fafb); color:inherit; }
        .quick-view-dialog select { display:block; width:100%; margin-top:.25rem; }
        .quick-view-dialog button { cursor:pointer; }
        .quick-view-dialog button:disabled { opacity:.5; cursor:not-allowed; }
        .quick-view-dialog button:focus-visible, .quick-view-dialog select:focus-visible { outline:3px solid #2563eb; outline-offset:2px; }
        .quick-view-thumbnails button[aria-pressed="true"] { border:2px solid #2563eb; }
        @media (max-width:640px) { .quick-view-content { grid-template-columns:minmax(0, 1fr); } .quick-view-dialog { max-height:95dvh; padding:1rem; } }
      `}</style>
    </div>
  );
}
