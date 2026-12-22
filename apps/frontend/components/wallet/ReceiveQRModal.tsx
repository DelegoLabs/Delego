"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@delegolabs/ui";
import {
  buildSep0007PayUri,
  isValidStellarAddress,
  validatePaymentAmount,
} from "../../lib/sep0007";
import { CopyButton } from "./CopyButton";

export interface ReceiveQRModalProps {
  isOpen: boolean;
  address: string;
  /** Passphrase used by the active network so wallets stay in sync. */
  networkPassphrase?: string | null;
  onClose: () => void;
}

/**
 * Accessible "Receive" dialog (#1344): renders a SEP-0007 QR code plus the
 * copyable payment URI and public key. The amount is optional — leaving it
 * blank lets the sender choose.
 */
export function ReceiveQRModal({
  isOpen,
  address,
  networkPassphrase,
  onClose,
}: ReceiveQRModalProps) {
  const [amount, setAmount] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const amountInputRef = useRef<HTMLInputElement>(null);

  const amountValidation = useMemo(
    () => validatePaymentAmount(amount),
    [amount]
  );

  const addressValid = isValidStellarAddress(address);

  const paymentUri = useMemo(() => {
    if (!addressValid || !amountValidation.ok) return null;
    try {
      return buildSep0007PayUri({
        destination: address,
        amount: amountValidation.amount,
        networkPassphrase: networkPassphrase ?? undefined,
      });
    } catch {
      return null;
    }
  }, [address, addressValid, amountValidation, networkPassphrase]);

  useEffect(() => {
    if (!isOpen) return;
    setAmount("");
    setQrError(null);
    setQrDataUrl(null);
    const timer = setTimeout(() => amountInputRef.current?.focus(), 0);
    return () => clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !paymentUri) {
      setQrDataUrl(null);
      return;
    }

    let active = true;
    const generate = async () => {
      try {
        const QRCode = (await import("qrcode")).default;
        const dataUrl = await QRCode.toDataURL(paymentUri, {
          width: 260,
          margin: 2,
          color: { dark: "#000000", light: "#ffffff" },
          errorCorrectionLevel: "M",
        });
        if (active) {
          setQrDataUrl(dataUrl);
          setQrError(null);
        }
      } catch {
        if (active) {
          setQrDataUrl(null);
          setQrError("Could not generate the QR code. Try again.");
        }
      }
    };
    void generate();
    return () => {
      active = false;
    };
  }, [isOpen, paymentUri]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const amountError = amountValidation.ok ? null : amountValidation.error;

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1rem",
        zIndex: 60,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="receive-qr-title"
        aria-describedby="receive-qr-description"
        style={{
          background: "#fff",
          color: "#111827",
          borderRadius: "0.75rem",
          padding: "1.25rem",
          width: "100%",
          maxWidth: 440,
          maxHeight: "90vh",
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: "0.875rem",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "0.75rem",
          }}
        >
          <div>
            <h2
              id="receive-qr-title"
              style={{ margin: 0, fontSize: "1.125rem" }}
            >
              Receive payment
            </h2>
            <p
              id="receive-qr-description"
              style={{
                margin: "0.25rem 0 0",
                fontSize: "0.8125rem",
                color: "#6b7280",
              }}
            >
              Scan this code with a Stellar wallet, or copy the payment link.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receive payment dialog"
            style={{
              border: "none",
              background: "transparent",
              fontSize: "1.25rem",
              lineHeight: 1,
              cursor: "pointer",
              color: "#6b7280",
            }}
          >
            ×
          </button>
        </div>

        {!addressValid ? (
          <p
            role="alert"
            style={{ margin: 0, color: "#dc2626", fontSize: "0.8125rem" }}
          >
            A valid Stellar public key is required to create a payment request.
          </p>
        ) : (
          <>
            <label
              htmlFor="receive-amount"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.375rem",
                fontSize: "0.8125rem",
                fontWeight: 600,
              }}
            >
              Amount (optional, XLM)
              <input
                id="receive-amount"
                ref={amountInputRef}
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="e.g. 25"
                aria-invalid={amountError ? true : undefined}
                aria-describedby={
                  amountError ? "receive-amount-error" : undefined
                }
                style={{
                  padding: "0.5rem 0.625rem",
                  borderRadius: "0.375rem",
                  border: `1px solid ${amountError ? "#dc2626" : "#d1d5db"}`,
                  fontSize: "0.875rem",
                }}
              />
            </label>
            {amountError && (
              <p
                id="receive-amount-error"
                role="alert"
                style={{ margin: 0, color: "#dc2626", fontSize: "0.75rem" }}
              >
                {amountError}
              </p>
            )}

            <div
              style={{
                display: "flex",
                justifyContent: "center",
                padding: "0.5rem 0",
              }}
            >
              {qrError ? (
                <p
                  role="alert"
                  style={{ margin: 0, color: "#dc2626", fontSize: "0.8125rem" }}
                >
                  {qrError}
                </p>
              ) : qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- QR code is a data URL
                <img
                  src={qrDataUrl}
                  alt="Payment QR code"
                  width={260}
                  height={260}
                  style={{
                    border: "1px solid #e5e7eb",
                    borderRadius: "0.5rem",
                    padding: "0.5rem",
                    background: "#fff",
                  }}
                />
              ) : (
                <p
                  role="status"
                  style={{ margin: 0, color: "#6b7280", fontSize: "0.8125rem" }}
                >
                  Generating QR code…
                </p>
              )}
            </div>

            {paymentUri && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.375rem",
                }}
              >
                <span
                  style={{
                    fontSize: "0.75rem",
                    fontWeight: 600,
                    color: "#374151",
                  }}
                >
                  Payment URI
                </span>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                  }}
                >
                  <code
                    style={{
                      flex: 1,
                      minWidth: 0,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      fontFamily: "monospace",
                      fontSize: "0.75rem",
                      background: "#f3f4f6",
                      borderRadius: "0.375rem",
                      padding: "0.5rem",
                    }}
                    title={paymentUri}
                  >
                    {paymentUri}
                  </code>
                  <CopyButton value={paymentUri} label="Copy payment URI">
                    Copy
                  </CopyButton>
                </div>
              </div>
            )}

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.375rem",
              }}
            >
              <span
                style={{
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  color: "#374151",
                }}
              >
                Stellar public key
              </span>
              <div
                style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
              >
                <code
                  style={{
                    flex: 1,
                    minWidth: 0,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontFamily: "monospace",
                    fontSize: "0.75rem",
                    background: "#f3f4f6",
                    borderRadius: "0.375rem",
                    padding: "0.5rem",
                  }}
                  title={address}
                >
                  {address}
                </code>
                <CopyButton value={address} label="Copy Stellar public key">
                  Copy
                </CopyButton>
              </div>
            </div>
          </>
        )}

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            marginTop: "0.25rem",
          }}
        >
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
