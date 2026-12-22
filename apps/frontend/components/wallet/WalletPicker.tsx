"use client";

import { useEffect, useRef } from "react";
import { Badge, Button } from "@delegolabs/ui";
import { useWalletAdapters } from "../../hooks/useWalletAdapters";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import type { WalletId } from "../../lib/wallet";

/**
 * Optional localized labels for {@link WalletPicker} and
 * {@link WalletPickerModal}. Every field defaults to English so existing
 * callers and unit tests outside a `NextIntlClientProvider` continue to work
 * unchanged.
 */
export interface WalletPickerLabels {
  availableWalletsAriaLabel: string;
  statusChecking: string;
  statusNotInstalled: string;
  statusReady: string;
  statusConnected: string;
  connecting: string;
  connectWith: (name: string) => string;
  installWallet: (name: string) => string;
  modalTitle: string;
  modalDescription: string;
  cancelLabel: string;
}

const DEFAULT_LABELS: WalletPickerLabels = {
  availableWalletsAriaLabel: "Available wallets",
  statusChecking: "Checking…",
  statusNotInstalled: "Not installed",
  statusReady: "Ready to connect",
  statusConnected: "Connected",
  connecting: "Connecting…",
  connectWith: (name) => `Connect with ${name}`,
  installWallet: (name) => `Install ${name}`,
  modalTitle: "Choose a wallet",
  modalDescription:
    "Connect with an installed extension, or install one to continue. Your choice is remembered for this browser.",
  cancelLabel: "Cancel",
};

export interface WalletPickerProps {
  /**
   * Called with the chosen wallet id — the owner (button, wallet page)
   * performs the actual `connect`, so connection state stays where it lives.
   */
  onConnect: (id: WalletId) => void | Promise<unknown>;
  /** True while a connection attempt is in flight. */
  connecting?: boolean;
  /** Wallet currently selected in this browser (marked "Selected"). */
  selectedId?: WalletId | null;
  /** Wallet this owner is connected with, if any. */
  connectedId?: WalletId | null;
  /** Connection error to surface under the list. */
  error?: string | null;
  /** Optional localized copy overrides (e.g. from `next-intl`). */
  labels?: Partial<WalletPickerLabels>;
  /** Optional short descriptions rendered under each wallet name. */
  descriptions?: Partial<Record<WalletId, string>>;
}

function statusFor(
  wallet: {
    id: WalletId;
    installed: boolean | null;
  },
  labels: WalletPickerLabels
): { label: string; tone: "info" | "success" | "warning" | "neutral" } {
  if (wallet.installed === null) {
    return { label: labels.statusChecking, tone: "neutral" };
  }
  if (!wallet.installed) {
    return { label: labels.statusNotInstalled, tone: "warning" };
  }
  return { label: labels.statusReady, tone: "neutral" };
}

/**
 * Lists every registered wallet adapter with its install state: detected
 * wallets get a connect action, missing ones an install link. Rendered
 * inline on the login and wallet pages and inside the connect dialog.
 */
export function WalletPicker({
  onConnect,
  connecting = false,
  selectedId,
  connectedId,
  error,
  labels: labelOverrides,
  descriptions,
}: WalletPickerProps) {
  const { wallets } = useWalletAdapters();
  const labels: WalletPickerLabels = {
    ...DEFAULT_LABELS,
    ...labelOverrides,
  };

  return (
    <div className="wallet-picker">
      <ul
        aria-label={labels.availableWalletsAriaLabel}
        className="wallet-picker-list"
      >
        {wallets.map((wallet) => {
          const isConnected = connectedId === wallet.id;
          const isSelected = selectedId === wallet.id;
          const status = isConnected
            ? { label: labels.statusConnected, tone: "success" as const }
            : statusFor(wallet, labels);
          const isConnecting = connecting && isSelected && !isConnected;
          const description = descriptions?.[wallet.id];

          return (
            <li
              key={wallet.id}
              className={`wallet-picker-item${isSelected ? " is-selected" : ""}${isConnected ? " is-connected" : ""}`}
            >
              <span className="wallet-picker-meta">
                <span className="wallet-picker-header">
                  <span className="wallet-picker-name">{wallet.name}</span>
                  <Badge tone={status.tone}>{status.label}</Badge>
                </span>
                {description && (
                  <span className="wallet-picker-description">
                    {description}
                  </span>
                )}
              </span>

              {isConnected || wallet.installed === null ? null : (
                <>
                  {wallet.installed === false ? (
                    <a
                      href={wallet.installUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      referrerPolicy="no-referrer"
                      className="wallet-picker-install-link"
                    >
                      {labels.installWallet(wallet.name)}
                    </a>
                  ) : (
                    <Button
                      variant="secondary"
                      onClick={() => void onConnect(wallet.id)}
                      disabled={connecting}
                      loading={isConnecting}
                      style={{ whiteSpace: "nowrap" }}
                    >
                      {isConnecting
                        ? labels.connecting
                        : labels.connectWith(wallet.name)}
                    </Button>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>

      {error && (
        <p role="alert" className="wallet-picker-error">
          {error}
        </p>
      )}
    </div>
  );
}

export interface WalletPickerModalProps extends WalletPickerProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Dialog wrapper around {@link WalletPicker} — the wallet picker opened by
 * "Connect Wallet" in the header, on the home page, and on the wallet page.
 */
export function WalletPickerModal({
  isOpen,
  onClose,
  labels: labelOverrides,
  ...pickerProps
}: WalletPickerModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const labels: WalletPickerLabels = {
    ...DEFAULT_LABELS,
    ...labelOverrides,
  };

  useFocusTrap({ containerRef: panelRef, isActive: isOpen });

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="approval-drawer-overlay" onClick={onClose}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={labels.modalTitle}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="wallet-picker-modal"
      >
        <div>
          <h2 className="wallet-picker-modal-title">{labels.modalTitle}</h2>
          <p className="wallet-picker-modal-description">
            {labels.modalDescription}
          </p>
        </div>

        <WalletPicker {...pickerProps} labels={labels} />

        <div className="form-actions">
          <Button variant="ghost" type="button" onClick={onClose}>
            {labels.cancelLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
