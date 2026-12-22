"use client";

import React, { useRef, useState } from "react";
import type { LedgerConnectionState } from "@delegolabs/types";
import { Button } from "@delegolabs/ui";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import {
  ledgerAdapter,
  DEFAULT_LEDGER_BIP32_PATH,
} from "../../lib/wallet/ledgerAdapter";

/**
 * Optional localized labels for {@link LedgerConnectionWizard}. Defaults keep
 * existing tests and callers outside a `NextIntlClientProvider` unchanged.
 */
export interface LedgerConnectionWizardLabels {
  title: string;
  closeAriaLabel: string;
  step1: string;
  step2: string;
  step3: string;
  step4: string;
  bip32PathLabel: string;
  connecting: string;
  connect: string;
  connectedTitle: string;
  deviceLabel: (device: string) => string;
  deviceFallback: string;
  publicKeyLabel: (publicKey: string) => string;
  connectFailed: string;
  done: string;
  cancel: string;
}

const DEFAULT_LABELS: LedgerConnectionWizardLabels = {
  title: "Connect Ledger Hardware Wallet",
  closeAriaLabel: "Close Ledger wizard",
  step1: "Connect your Ledger device via USB.",
  step2: "Unlock your device with your PIN.",
  step3: "Open the Stellar application on your Ledger device.",
  step4: "Click Connect Ledger below.",
  bip32PathLabel: "BIP32 Derivation Path",
  connecting: "Connecting...",
  connect: "Connect Ledger",
  connectedTitle: "Ledger Connected Successfully!",
  deviceLabel: (device) => `Device: ${device}`,
  deviceFallback: "Ledger Device",
  publicKeyLabel: (publicKey) => `Public Key: ${publicKey}`,
  connectFailed: "Failed to connect to Ledger device.",
  done: "Done",
  cancel: "Cancel",
};

export interface LedgerConnectionWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onConnected?: (state: LedgerConnectionState) => void;
  labels?: Partial<LedgerConnectionWizardLabels>;
}

export function LedgerConnectionWizard({
  isOpen,
  onClose,
  onConnected,
  labels: labelOverrides,
}: LedgerConnectionWizardProps) {
  const [bip32Path, setBip32Path] = useState(DEFAULT_LEDGER_BIP32_PATH);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<LedgerConnectionState>({
    isConnected: false,
    bip32Path: DEFAULT_LEDGER_BIP32_PATH,
    isAppOpen: false,
  });

  const labels: LedgerConnectionWizardLabels = {
    ...DEFAULT_LABELS,
    ...labelOverrides,
  };

  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap({ containerRef: dialogRef, isActive: isOpen, onEscape: onClose });

  if (!isOpen) return null;

  const handleConnect = async () => {
    setLoading(true);
    setError(null);
    try {
      const connState = await ledgerAdapter.connectLedger(bip32Path);
      setState(connState);
      if (onConnected) {
        onConnected(connState);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : labels.connectFailed
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      className="ledger-wizard-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ledger-wizard-title"
      onClick={onClose}
    >
      <div
        className="ledger-wizard-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ledger-wizard-header">
          <h2 id="ledger-wizard-title" className="ledger-wizard-title">
            {labels.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="ledger-wizard-close"
            aria-label={labels.closeAriaLabel}
          >
            ✕
          </button>
        </div>

        <div className="ledger-wizard-body">
          <ol className="ledger-wizard-steps">
            <li>{labels.step1}</li>
            <li>{labels.step2}</li>
            <li>{labels.step3}</li>
            <li>{labels.step4}</li>
          </ol>

          <div className="ledger-wizard-field">
            <label htmlFor="ledger-bip32-path" className="ledger-wizard-label">
              {labels.bip32PathLabel}
            </label>
            <input
              id="ledger-bip32-path"
              type="text"
              value={bip32Path}
              onChange={(e) => setBip32Path(e.target.value)}
              className="ledger-wizard-input"
            />
          </div>

          {error && (
            <div role="alert" className="ledger-wizard-error">
              {error}
            </div>
          )}

          {state.isConnected && (
            <div role="status" className="ledger-wizard-success">
              <p className="ledger-wizard-success-title">
                {labels.connectedTitle}
              </p>
              <p>
                {labels.deviceLabel(state.deviceModel || labels.deviceFallback)}
              </p>
              <p className="ledger-wizard-pubkey">
                {labels.publicKeyLabel(state.publicKey ?? "")}
              </p>
            </div>
          )}
        </div>

        <div className="ledger-wizard-actions">
          <Button variant="secondary" type="button" onClick={onClose}>
            {state.isConnected ? labels.done : labels.cancel}
          </Button>
          {!state.isConnected && (
            <Button
              variant="primary"
              type="button"
              onClick={() => void handleConnect()}
              disabled={loading}
              loading={loading}
            >
              {loading ? labels.connecting : labels.connect}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
