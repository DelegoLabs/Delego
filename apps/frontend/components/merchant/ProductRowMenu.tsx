"use client";

import { useEffect, useRef, useState } from "react";
import type { MerchantProduct } from "../../lib/merchantCatalog";

export function ProductRowMenu({
  product,
  onDuplicate,
}: {
  product: MerchantProduct;
  onDuplicate: (product: MerchantProduct) => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = `product-actions-${product.id}`;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  const moveFocus = (direction: 1 | -1) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []
    );
    if (items.length === 0) return;
    const currentIndex = items.findIndex((item) => item === document.activeElement);
    const nextIndex =
      currentIndex === -1
        ? direction === 1
          ? 0
          : items.length - 1
        : (currentIndex + direction + items.length) % items.length;
    items[nextIndex]?.focus();
  };

  return (
    <div
      ref={containerRef}
      style={{ position: "relative", alignSelf: "flex-end" }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setOpen(false);
          triggerRef.current?.focus();
          return;
        }
        if (!open || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
        e.preventDefault();
        moveFocus(e.key === "ArrowDown" ? 1 : -1);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Actions for ${product.title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
        style={{
          border: "1px solid #d1d5db",
          borderRadius: "0.375rem",
          background: "var(--color-bg-surface)",
          padding: "0 0.5rem",
          cursor: "pointer",
          lineHeight: 1.5,
        }}
      >
        ⋯
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 4px)",
            zIndex: 10,
            minWidth: 140,
            background: "var(--color-bg-surface)",
            border: "1px solid #e5e7eb",
            borderRadius: "0.5rem",
            boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
            padding: "0.25rem",
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onDuplicate(product);
            }}
            style={{
              display: "block",
              width: "100%",
              textAlign: "left",
              border: "none",
              background: "transparent",
              padding: "0.375rem 0.5rem",
              fontSize: "0.8125rem",
              cursor: "pointer",
            }}
          >
            Duplicate
          </button>
        </div>
      )}
    </div>
  );
}
