/** A merchant's webhook endpoint configuration. */
export interface MerchantWebhookConfig {
  webhookUrl: string;
  secretKey: string;
  subscribedEvents: (
    | "order.created"
    | "escrow.funded"
    | "escrow.released"
    | "dispute.opened"
  )[];
  isActive: boolean;
}

export const WEBHOOK_EVENT_TYPES: MerchantWebhookConfig["subscribedEvents"] = [
  "order.created",
  "escrow.funded",
  "escrow.released",
  "dispute.opened",
];

const STORAGE_KEY = "delego_merchant_webhook_config";

export const DEFAULT_MERCHANT_WEBHOOK_CONFIG: MerchantWebhookConfig = {
  webhookUrl: "",
  secretKey: "",
  subscribedEvents: [],
  isActive: false,
};

export function loadMerchantWebhookConfig(): MerchantWebhookConfig {
  if (typeof window === "undefined") return DEFAULT_MERCHANT_WEBHOOK_CONFIG;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return DEFAULT_MERCHANT_WEBHOOK_CONFIG;
    return { ...DEFAULT_MERCHANT_WEBHOOK_CONFIG, ...JSON.parse(stored) };
  } catch {
    return DEFAULT_MERCHANT_WEBHOOK_CONFIG;
  }
}

export function saveMerchantWebhookConfig(config: MerchantWebhookConfig): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

/** Generates a random webhook signing secret (32 bytes, hex-encoded). */
export function generateWebhookSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Requires HTTPS in production (per acceptance criteria); allows http:// only for localhost during development. */
export function isValidWebhookUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:") return true;
    if (parsed.protocol === "http:" && process.env.NODE_ENV !== "production") {
      return parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    }
    return false;
  } catch {
    return false;
  }
}

export type MerchantWebhookEventType = MerchantWebhookConfig["subscribedEvents"][number];

export interface MerchantWebhookTestPingResult {
  ok: boolean;
  httpStatus: number;
  durationMs: number;
  responseBody?: string;
  error?: string;
}

/** Builds a representative sample payload for the given webhook event type. */
export function buildMerchantWebhookSamplePayload(
  eventType: MerchantWebhookEventType = "order.created",
): Record<string, unknown> {
  const now = new Date().toISOString();
  const base = {
    id: `evt_test_${Math.random().toString(36).slice(2, 10)}`,
    type: eventType,
    createdAt: now,
    test: true,
  };

  switch (eventType) {
    case "escrow.funded":
      return {
        ...base,
        data: {
          escrowId: "esc_test_0001",
          orderId: "ord_test_0001",
          amount: "100.00",
          currency: "USD",
          fundedAt: now,
        },
      };
    case "escrow.released":
      return {
        ...base,
        data: {
          escrowId: "esc_test_0001",
          orderId: "ord_test_0001",
          amount: "100.00",
          currency: "USD",
          releasedAt: now,
        },
      };
    case "dispute.opened":
      return {
        ...base,
        data: {
          disputeId: "dsp_test_0001",
          orderId: "ord_test_0001",
          reason: "Test dispute",
          openedAt: now,
        },
      };
    case "order.created":
    default:
      return {
        ...base,
        data: {
          orderId: "ord_test_0001",
          amount: "100.00",
          currency: "USD",
          createdAt: now,
        },
      };
  }
}

/**
 * Sends a test ping to the merchant's configured webhook endpoint and reports
 * the live HTTP status and round-trip latency.
 */
export async function sendMerchantWebhookTestPing(
  config: MerchantWebhookConfig,
  eventType: MerchantWebhookEventType = "order.created",
): Promise<MerchantWebhookTestPingResult> {
  const url = config.webhookUrl?.trim() ?? "";

  if (!url) {
    return { ok: false, httpStatus: 0, durationMs: 0, error: "No webhook URL configured." };
  }

  if (!isValidWebhookUrl(url)) {
    return {
      ok: false,
      httpStatus: 0,
      durationMs: 0,
      error: "Webhook URL is invalid. Use an HTTPS endpoint (http://localhost is allowed in development).",
    };
  }

  const payload = buildMerchantWebhookSamplePayload(eventType);
  const startedAt = performance.now();

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const durationMs = Math.round(performance.now() - startedAt);
    let responseBody: string | undefined;
    try {
      responseBody = await response.text();
    } catch {
      responseBody = undefined;
    }
    return {
      ok: response.ok,
      httpStatus: response.status,
      durationMs,
      responseBody: responseBody || undefined,
      error: response.ok ? undefined : `Endpoint responded with HTTP ${response.status}.`,
    };
  } catch (err) {
    const durationMs = Math.round(performance.now() - startedAt);
    return {
      ok: false,
      httpStatus: 0,
      durationMs,
      error: err instanceof Error ? err.message : "Network error while sending test ping.",
    };
  }
}
