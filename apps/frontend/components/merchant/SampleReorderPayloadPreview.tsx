"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildSampleRestockPayload,
  type AutoReorderConfig,
  type SupplierPingRecord,
} from "../../lib/autoReorder";

export interface SampleReorderPayloadPreviewProps {
  /** Current form values; the sample reflects them before they are saved. */
  config: Pick<AutoReorderConfig, "reorderQuantity" | "minimumThreshold" | "authHeaderMasked">;
  /** Most recent Mock Ping, or null if the endpoint has never been pinged. */
  lastPing: SupplierPingRecord | null;
}

type CopyState = "idle" | "copied" | "failed";

/**
 * Fixed example time for the sample. Using the current time would render
 * differently on the server and the client and cause a hydration mismatch;
 * real dispatches use the time they are sent.
 */
const SAMPLE_TIMESTAMP = new Date("2025-01-01T12:00:00.000Z");

function formatLastPing(lastPing: SupplierPingRecord | null): string {
  if (!lastPing) return "Never";
  const when = new Date(lastPing.at).toLocaleString();
  const outcome = lastPing.ok ? "reachable" : "failed";
  return lastPing.status !== undefined
    ? `${when} (${outcome}, HTTP ${lastPing.status})`
    : `${when} (${outcome})`;
}

/**
 * Collapsible preview of the JSON body POSTed to the supplier webhook when
 * stock falls to the minimum threshold, with a copy button and the time of
 * the last Mock Ping.
 */
export function SampleReorderPayloadPreview({
  config,
  lastPing,
}: SampleReorderPayloadPreviewProps) {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const payloadJson = useMemo(
    () =>
      JSON.stringify(
        buildSampleRestockPayload({
          reorderQuantity: config.reorderQuantity,
          minimumThreshold: config.minimumThreshold,
        }, SAMPLE_TIMESTAMP),
        null,
        2
      ),
    [config.reorderQuantity, config.minimumThreshold]
  );

  useEffect(() => {
    return () => {
      if (resetTimer.current !== null) clearTimeout(resetTimer.current);
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(payloadJson);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
    if (resetTimer.current !== null) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => {
      resetTimer.current = null;
      setCopyState("idle");
    }, 2000);
  };

  return (
    <details
      data-testid="sample-reorder-payload"
      style={{
        border: "1px solid #e5e7eb",
        borderRadius: "0.5rem",
        padding: "0.625rem 0.875rem",
        fontSize: "0.8125rem",
      }}
    >
      <summary style={{ cursor: "pointer", fontWeight: 600 }}>
        Sample Reorder Payload
      </summary>

      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", marginTop: "0.625rem" }}>
        <p style={{ margin: 0, color: "#6b7280" }}>
          Sent as an HTTP <code>POST</code> with{" "}
          <code>Content-Type: application/json</code>
          {config.authHeaderMasked ? (
            <>
              {" "}and your <code>Authorization</code> header
            </>
          ) : null}
          {" "}when a product&apos;s stock falls to or below the minimum threshold.
        </p>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
          <span data-testid="sample-reorder-last-ping" style={{ color: "#6b7280" }}>
            Last ping: {formatLastPing(lastPing)}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy sample reorder payload"
            data-testid="sample-reorder-copy-button"
            style={{
              padding: "0.25rem 0.625rem",
              borderRadius: "0.375rem",
              border: "1px solid #d1d5db",
              background: "#ffffff",
              fontSize: "0.75rem",
              cursor: "pointer",
            }}
          >
            {copyState === "copied" ? "Copied" : copyState === "failed" ? "Copy failed" : "Copy"}
          </button>
        </div>

        <pre
          data-testid="sample-reorder-payload-json"
          style={{
            margin: 0,
            padding: "0.75rem",
            borderRadius: "0.375rem",
            background: "#f9fafb",
            border: "1px solid #e5e7eb",
            fontSize: "0.75rem",
            overflowX: "auto",
          }}
        >
          <code>{payloadJson}</code>
        </pre>

        <span role="status" aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
          {copyState === "copied" ? "Sample payload copied to clipboard" : copyState === "failed" ? "Could not copy sample payload" : ""}
        </span>
      </div>
    </details>
  );
}
