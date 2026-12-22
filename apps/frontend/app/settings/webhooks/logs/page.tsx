"use client";

import { useCallback, useMemo, useState } from "react";
import { Button } from "@delegolabs/ui";
import { WebhookDeliveryLogViewer } from "../../../../components/settings/WebhookDeliveryLogViewer";
import {
  clearWebhookDeliveryLogs,
  formatDuration,
  recordWebhookDelivery,
  replayDelivery,
  sendTestEvent,
  statusLabel,
  type WebhookDeliveryLog,
} from "../../../../lib/webhookDeliveryLog";
import {
  buildLatencySeries,
  summarizeLatency,
} from "../../../../lib/webhookHealth";
import { loadMerchantWebhookConfig } from "../../../../lib/merchantWebhooks";

type LiveFeedback = {
  status?: number;
  latencyMs?: number;
  error?: string;
  inFlight: boolean;
};

const rowKey = (log: WebhookDeliveryLog) =>
  `${log.eventId}:${log.deliveredAt}`;

/**
 * Webhook delivery diagnostics (#725).
 *
 * Re-delivery is a direct POST from the browser, matching the "send test
 * webhook" path in `MerchantWebhookCard`. The gateway does not expose a
 * delivery-list endpoint yet, so entries are appended client-side.
 */
export default function WebhookLogsPage() {
  const [logs, setLogs] = useState<WebhookDeliveryLog[] | undefined>(undefined);
  const [testFeedback, setTestFeedback] = useState<LiveFeedback | null>(null);
  const [rowFeedback, setRowFeedback] = useState<Map<string, LiveFeedback>>(
    () => new Map(),
  );

  const updateRowFeedback = useCallback(
    (key: string, feedback: LiveFeedback) => {
      setRowFeedback((prev) => {
        const next = new Map(prev);
        next.set(key, feedback);
        return next;
      });
    },
    [],
  );

  const handleSendTestEvent = useCallback(async () => {
    setTestFeedback({ inFlight: true });
    try {
      const config = loadMerchantWebhookConfig();
      if (!config.webhookUrl) {
        setTestFeedback({
          inFlight: false,
          error: "Set a webhook URL before sending a test event.",
        });
        return;
      }
      const log = await sendTestEvent(config.webhookUrl);
      setLogs(recordWebhookDelivery(log));
      const ok = log.httpStatus >= 200 && log.httpStatus <= 299;
      setTestFeedback({
        status: log.httpStatus,
        latencyMs: log.durationMs,
        inFlight: false,
        error: ok ? undefined : `Endpoint returned ${log.httpStatus}.`,
      });
    } catch (error) {
      setTestFeedback({
        inFlight: false,
        error: error instanceof Error ? error.message : "Test event failed.",
      });
    }
  }, []);

  const handleRetry = useCallback(
    async (log: WebhookDeliveryLog) => {
      const key = rowKey(log);
      updateRowFeedback(key, { inFlight: true });
      try {
        const result = await replayDelivery(log);
        setLogs(recordWebhookDelivery(result));
        updateRowFeedback(key, {
          status: result.httpStatus,
          latencyMs: result.durationMs,
          inFlight: false,
        });
        if (result.httpStatus < 200 || result.httpStatus > 299) {
          throw new Error(`Endpoint returned ${result.httpStatus}.`);
        }
      } catch (error) {
        updateRowFeedback(key, {
          inFlight: false,
          error: error instanceof Error ? error.message : "Replay failed.",
        });
        throw error;
      }
    },
    [updateRowFeedback],
  );

  const handleClear = useCallback(() => {
    clearWebhookDeliveryLogs();
    setLogs([]);
    setRowFeedback(new Map());
  }, []);

  const latencySeries = useMemo(
    () => buildLatencySeries(logs ?? []),
    [logs],
  );
  const latencySummary = useMemo(
    () => summarizeLatency(latencySeries),
    [latencySeries],
  );

  return (
    <div className="settings-page">
      <header className="header">
        <h1>Webhook activity</h1>
        <p>Recent outgoing deliveries with status codes, timings, and payloads.</p>
      </header>

      <div className="form-actions">
        <Button
          variant="primary"
          type="button"
          disabled={testFeedback?.inFlight}
          onClick={handleSendTestEvent}
        >
          {testFeedback?.inFlight ? "Sending test event…" : "Send Test Event"}
        </Button>
        {testFeedback && (
          <span className="delivery-feedback" role="status">
            {testFeedback.inFlight
              ? "Sending…"
              : testFeedback.error
                ? testFeedback.error
                : `${statusLabel(testFeedback.status ?? 0)} · ${formatDuration(
                    testFeedback.latencyMs ?? 0,
                  )}`}
          </span>
        )}
      </div>

      <section className="latency-chart" aria-label="Delivery latency">
        <h2>Delivery latency</h2>
        {latencySeries.length === 0 ? (
          <p className="empty-state">No timed deliveries yet.</p>
        ) : (
          <>
            <svg
              role="img"
              aria-label="Delivery latency over time"
              width="100%"
              height="120"
              viewBox={`0 0 ${Math.max(latencySeries.length, 1) * 12} 120`}
              preserveAspectRatio="none"
            >
              {latencySeries.map((point, index) => {
                const max = Math.max(latencySummary?.maxMs ?? 0, 1);
                const height = Math.max((point.durationMs / max) * 110, 1);
                return (
                  <rect
                    key={`${point.timestamp.getTime()}-${index}`}
                    x={index * 12 + 1}
                    y={120 - height}
                    width={10}
                    height={height}
                    fill="currentColor"
                  >
                    <title>{formatDuration(point.durationMs)}</title>
                  </rect>
                );
              })}
            </svg>
            <dl className="latency-summary">
              <div>
                <dt>Min</dt>
                <dd>{formatDuration(latencySummary?.minMs ?? 0)}</dd>
              </div>
              <div>
                <dt>Avg</dt>
                <dd>{formatDuration(latencySummary?.averageMs ?? 0)}</dd>
              </div>
              <div>
                <dt>Max</dt>
                <dd>{formatDuration(latencySummary?.maxMs ?? 0)}</dd>
              </div>
            </dl>
          </>
        )}
      </section>

      <WebhookDeliveryLogViewer logs={logs} onRetry={handleRetry} />

      {rowFeedback.size > 0 && (
        <ul className="row-feedback" aria-live="polite">
          {Array.from(rowFeedback.entries()).map(([key, feedback]) => (
            <li key={key}>
              {feedback.inFlight
                ? "Replaying…"
                : feedback.error
                  ? feedback.error
                  : `${statusLabel(feedback.status ?? 0)} · ${formatDuration(
                      feedback.latencyMs ?? 0,
                    )}`}
            </li>
          ))}
        </ul>
      )}

      <div className="form-actions">
        <Button variant="ghost" type="button" onClick={handleClear}>
          Clear log
        </Button>
        <Button
          variant="secondary"
          type="button"
          onClick={() => setLogs(undefined)}
        >
          Reload from storage
        </Button>
      </div>
    </div>
  );
}
