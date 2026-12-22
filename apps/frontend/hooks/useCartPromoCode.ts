"use client";

import { useEffect, useRef, useState } from "react";
import { computeCartSummary, type CartItem } from "../lib/cart";
import { validatePromoCode, type AppliedPromoCode } from "../lib/promoCode";

const PROMO_ERROR_STORAGE_KEY = "delego_cart_promo_error";

interface PersistedPromoError {
  key: string;
  code: string;
  message: string;
}

function readPersistedPromoError(): PersistedPromoError | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PROMO_ERROR_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as PersistedPromoError).key === "string" &&
      typeof (parsed as PersistedPromoError).code === "string" &&
      typeof (parsed as PersistedPromoError).message === "string"
    ) {
      return parsed as PersistedPromoError;
    }
  } catch {
    // Ignore malformed or unavailable storage.
  }
  return null;
}

function writePersistedPromoError(value: PersistedPromoError | null): void {
  if (typeof window === "undefined") return;
  try {
    if (value) {
      window.localStorage.setItem(PROMO_ERROR_STORAGE_KEY, JSON.stringify(value));
    } else {
      window.localStorage.removeItem(PROMO_ERROR_STORAGE_KEY);
    }
  } catch {
    // Ignore unavailable storage.
  }
}

/** Bind a validation result to the exact cart and merchant it was quoted for. */
export function useCartPromoCode(items: CartItem[]) {
  const [code, setCode] = useState("");
  const [selectedMerchant, setSelectedMerchant] = useState("");
  const merchants = [
    ...new Map(
      items.map((item) => [item.merchantId, item.merchantName])
    ).entries(),
  ];
  const merchantId = merchants.some(([id]) => id === selectedMerchant)
    ? selectedMerchant
    : (merchants[0]?.[0] ?? "");
  const key = JSON.stringify([merchantId, items]);
  const currentKey = useRef(key);
  currentKey.current = key;
  const requestRef = useRef<AbortController | null>(null);
  const [result, setResult] = useState<{
    key: string;
    promo: AppliedPromoCode;
  } | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(
    null
  );
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  useEffect(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    setPendingKey(null);
    setResult(null);
    setError(null);
    // Restore a promo-code error persisted for this exact cart (e.g. after reload).
    const persisted = readPersistedPromoError();
    if (persisted && persisted.key === key) {
      setCode(persisted.code);
      setError({ key, message: persisted.message });
    }
    return () => requestRef.current?.abort();
  }, [key]);

  function remove() {
    requestRef.current?.abort();
    requestRef.current = null;
    setPendingKey(null);
    setResult(null);
    setError(null);
    writePersistedPromoError(null);
  }

  async function apply() {
    remove();
    const trimmed = code.trim();
    if (!trimmed || !merchantId) return;
    const controller = new AbortController();
    requestRef.current = controller;
    setPendingKey(key);
    const merchantItems = items.filter(
      (item) => item.merchantId === merchantId
    );
    try {
      const discount = await validatePromoCode(
        {
          code: trimmed,
          merchantId,
          subtotalStroops: computeCartSummary(merchantItems).subtotalStroops,
          items: merchantItems.map(({ productId, quantity, priceStroops }) => ({
            productId,
            quantity,
            priceStroops,
          })),
        },
        controller.signal
      );
      if (
        !controller.signal.aborted &&
        currentKey.current === key &&
        requestRef.current === controller
      ) {
        setResult({ key, promo: { merchantId, discount } });
        writePersistedPromoError(null);
      }
    } catch (cause) {
      if (
        !controller.signal.aborted &&
        currentKey.current === key &&
        requestRef.current === controller
      ) {
        const message =
          cause instanceof Error && cause.name !== "TypeError"
            ? cause.message
            : "Unable to verify this coupon. Check your connection and try again.";
        setError({ key, message });
        writePersistedPromoError({ key, code: trimmed, message });
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setPendingKey(null);
      }
    }
  }

  return {
    code,
    setCode: (value: string) => {
      remove();
      setCode(value);
    },
    merchantId,
    setMerchantId: (value: string) => {
      remove();
      setSelectedMerchant(value);
    },
    merchants,
    apply,
    remove,
    pending: pendingKey === key,
    error: error?.key === key ? error.message : null,
    applied: result?.key === key ? result.promo : null,
  };
}
