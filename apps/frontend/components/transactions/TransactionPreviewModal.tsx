"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@delegolabs/ui";
import {
  decodeTransactionPreview,
  truncateAddress,
  type TransactionPreview,
  type DecodedOperation,
} from "../../lib/decodeTransactionPreview";
import { useNetwork } from "../../hooks/useNetwork";
import { useFeeSurgeGuard } from "../../hooks/useFeeSurgeGuard";
import { exceedsMaxFeeCap, isFeeAboveUserLimit, type GasFeeEstimate } from "../../lib/feeSurge";
import {
  simulateTransactionEnvelope,
  type SimulationDryRunResult,
} from "../../lib/simulationDryRun";
import { FeeSurgeWarningModal } from "./FeeSurgeWarningModal";
import { SimulationDryRunModal } from "./SimulationDryRunModal";

export interface TransactionPreviewModalProps {
  /** Unsigned transaction envelope XDR, built but not yet signed. */
  xdr: string;
  onCancel: () => void;
  /** Called once the user confirms — the caller performs the actual `signTransaction` call. */
  onConfirm: () => void | Promise<void>;
  confirming?: boolean;
}

function AddressField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current !== null) {
        clearTimeout(resetTimer.current);
        resetTimer.current = null;
      }
    };
  }, []);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      if (resetTimer.current !== null) {
        clearTimeout(resetTimer.current);
      }
      resetTimer.current = setTimeout(() => {
        resetTimer.current = null;
        setCopied(false);
      }, 1500);
    } catch {
      // Clipboard access can be denied by browser permissions — silently
      // no-op rather than surfacing an error for a non-critical convenience action.
    }
  }

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.375rem",
        fontSize: "0.8125rem",
      }}
    >
      <span style={{ color: "var(--color-text-muted, #6b7280)" }}>
        {label}:
      </span>
      <code title={value}>{truncateAddress(value)}</code>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Copy full ${label.toLowerCase()} address`}
        style={{
          background: "none",
          border: "none",
          cursor: "pointer",
          fontSize: "0.75rem",
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

function DecodedOperationRow({ operation }: { operation: DecodedOperation }) {
  if (operation.kind === "unrecognized") {
    return (
      <div
        role="alert"
        style={{
          padding: "0.625rem",
          borderRadius: "0.5rem",
          border: "1px solid #f59e0b",
          background: "#fffbeb",
        }}
      >
        <p style={{ margin: 0, fontWeight: 600 }}>Unrecognized operation</p>
        <p style={{ margin: "0.25rem 0 0", fontSize: "0.8125rem" }}>
          {operation.summary}
        </p>
        <details style={{ marginTop: "0.375rem" }}>
          <summary style={{ fontSize: "0.75rem", cursor: "pointer" }}>
            Raw details
          </summary>
          <pre style={{ fontSize: "0.75rem", whiteSpace: "pre-wrap" }}>
            {JSON.stringify(
              {
                operationType: operation.operationType,
                functionName: operation.functionName,
              },
              null,
              2
            )}
          </pre>
        </details>
      </div>
    );
  }

  const addressLabel =
    operation.kind === "escrow_release" ? "Recipient" : "Spender";
  const addressValue =
    operation.kind === "escrow_release"
      ? operation.recipient
      : operation.spender;

  return (
    <div
      style={{
        padding: "0.625rem",
        borderRadius: "0.5rem",
        border: "1px solid var(--color-border, #e5e7eb)",
      }}
    >
      <p style={{ margin: 0 }}>{operation.summary}</p>
      <div style={{ marginTop: "0.375rem" }}>
        <AddressField label={addressLabel} value={addressValue} />
      </div>
    </div>
  );
}

/**
 * Decodes and displays an unsigned transaction before it's handed to the
 * wallet adapter's `signTransaction` (#585). Never guesses at unknown
 * operations — see `lib/decodeTransactionPreview.ts`'s "unrecognized
 * operation" fallback, which shows the raw operation type/function name
 * instead of a fabricated summary.
 *
 * `onConfirm` is the only path that proceeds to signing — closing or
 * cancelling this modal must never invoke it.
 */
export function TransactionPreviewModal({
  xdr,
  onCancel,
  onConfirm,
  confirming = false,
}: TransactionPreviewModalProps) {
  const { network } = useNetwork();
  const dryRunRequest = useRef(0);
  const [mainnetAcknowledged, setMainnetAcknowledged] = useState(false);
  const [dryRunOpen, setDryRunOpen] = useState(false);
  const [dryRunLoading, setDryRunLoading] = useState(false);
  const [dryRun, setDryRun] = useState<SimulationDryRunResult | null>(null);
  const [surgeEstimate, setSurgeEstimate] = useState<GasFeeEstimate | null>(null);
  const { estimate, whenReady } = useFeeSurgeGuard();

  const preview = useMemo<TransactionPreview | { error: string }>(() => {
    try {
      return decodeTransactionPreview(xdr, network.networkPassphrase);
    } catch (err) {
      return {
        error:
          err instanceof Error ? err.message : "Failed to decode transaction.",
      };
    }
  }, [xdr, network.networkPassphrase]);

  const hasError = "error" in preview;
  const confirmBlockedByRevert = dryRun !== null && !dryRun.success;
  const requiresMainnetAcknowledgement = network.isLive;
  const mainnetBlocked = requiresMainnetAcknowledgement && !mainnetAcknowledged;

  // Re-require acknowledgement when the transaction or active network changes.
  useEffect(() => {
    setMainnetAcknowledged(false);
  }, [xdr, network.id]);

  async function handleOpenDryRun() {
    const requestId = dryRunRequest.current + 1;
    dryRunRequest.current = requestId;
    setDryRunOpen(true);
    setDryRunLoading(true);
    setDryRun(null);
    const result = await simulateTransactionEnvelope(
      xdr,
      network.sorobanRpcUrl,
      network.networkPassphrase
    );
    if (dryRunRequest.current !== requestId) return;
    setDryRun(result);
    setDryRunLoading(false);
  }

  function handleCloseDryRun() {
    dryRunRequest.current += 1;
    setDryRunOpen(false);
    setDryRunLoading(false);
  }

  async function handleConfirm() {
    if (mainnetBlocked) return;
    // The fee guard (#1002): the transaction may only proceed once the user
    // has acknowledged a fee above their comfort limit. Two things can trip
    // it — the network's recommended fee being over the limit, or the
    // transaction itself having been built with a fee over the limit.
    //
    // The estimate is awaited so a surge can't slip through the guard while
    // the fee-stats request is still in flight.
    const current = estimate ?? (await whenReady());
    if (current) {
      const overLimit =
        isFeeAboveUserLimit(current) ||
        (!hasError && exceedsMaxFeeCap(preview.fee, current.userConfiguredMaxFeeStroops));
      if (overLimit) {
        setSurgeEstimate(current);
        return;
      }
    }
    await onConfirm();
  }

  /** Postpone: the transaction stays unsigned and the preview is dismissed. */
  function handlePostponeSurge() {
    setSurgeEstimate(null);
    onCancel();
  }

  return (
    <div className="approval-drawer-overlay" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Review transaction before signing"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--color-surface, #fff)",
          borderRadius: "0.75rem",
          padding: "1.25rem",
          maxWidth: "30rem",
          margin: "8vh auto",
          display: "flex",
          flexDirection: "column",
          gap: "0.75rem",
        }}
      >
        <h2>Review before signing</h2>

        {hasError ? (
          <p role="alert" style={{ color: "#991b1b" }}>
            {preview.error}
          </p>
        ) : (
          <>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.5rem",
              }}
            >
              {preview.operations.map((op, i) => (
                <DecodedOperationRow key={i} operation={op} />
              ))}
            </div>

            <div
              style={{
                fontSize: "0.8125rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.25rem",
              }}
            >
              <AddressField label="From" value={preview.sourceAccount} />
              <span>Fee: {preview.fee} stroops</span>
              {preview.memo && <span>Memo: {preview.memo}</span>}
            </div>
          </>
        )}

        {requiresMainnetAcknowledgement && (
          <div
            role="alert"
            className="mainnet-transaction-warning"
            data-testid="mainnet-confirm-warning"
            style={{
              padding: "0.875rem",
              borderRadius: "0.5rem",
              border: "1px solid #059669",
              background: "#ecfdf5",
              color: "#065f46",
              display: "flex",
              flexDirection: "column",
              gap: "0.5rem",
            }}
          >
            <strong style={{ fontSize: "0.875rem" }}>
              Mainnet transaction — real funds
            </strong>
            <p style={{ margin: 0, fontSize: "0.8125rem" }}>
              You are about to sign a transaction on Stellar Mainnet. This will
              spend real XLM.
            </p>
            <label
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "0.5rem",
                fontSize: "0.8125rem",
                fontWeight: 600,
                cursor: confirming ? "not-allowed" : "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={mainnetAcknowledged}
                onChange={(e) => setMainnetAcknowledged(e.target.checked)}
                disabled={confirming}
              />
              I understand this transaction uses real mainnet funds.
            </label>
          </div>
        )}

        <div className="form-actions">
          <Button variant="ghost" onClick={onCancel} disabled={confirming}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            type="button"
            onClick={() => void handleOpenDryRun()}
            disabled={hasError || confirming}
          >
            Review simulation
          </Button>
          <Button
            variant="primary"
            onClick={() => void handleConfirm()}
            disabled={
              hasError || confirming || confirmBlockedByRevert || mainnetBlocked
            }
            loading={confirming}
          >
            Confirm & sign
          </Button>
        </div>
        <SimulationDryRunModal
          isOpen={dryRunOpen}
          result={dryRun}
          loading={dryRunLoading}
          confirming={confirming}
          onClose={handleCloseDryRun}
          onConfirm={async () => {
            if (!dryRun?.success || mainnetBlocked) return;
            await onConfirm();
            handleCloseDryRun();
          }}
        />
        {surgeEstimate && (
          <FeeSurgeWarningModal
            isOpen
            estimate={surgeEstimate}
            transactionFeeStroops={hasError ? undefined : preview.fee}
            approving={confirming}
            onApprove={async () => {
              setSurgeEstimate(null);
              await onConfirm();
            }}
            onPostpone={handlePostponeSurge}
          />
        )}
      </div>
    </div>
  );
}
