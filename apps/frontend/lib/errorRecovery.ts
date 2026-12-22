/**
 * Failure classification for error recovery surfaces (#1330).
 *
 * Error boundaries receive whatever the failing request threw — a fetch
 * `TypeError`, an SDK error carrying an HTTP status, or an opaque render error.
 * This module reduces that to a small, user-safe category so the UI can explain
 * what happened and what to do next without ever showing the raw message.
 */

export type FailureCategory = "offline" | "network" | "http" | "unknown";

export interface FailureClassification {
  category: FailureCategory;
  /** Short, non-sensitive hint shown next to the explanation. */
  code: string | null;
  /** HTTP status when the failure came from a response. */
  status: number | null;
}

export interface ClassifyFailureOptions {
  /** Overrides `navigator.onLine` — useful for tests and SSR. */
  isOnline?: boolean;
}

export interface FailureCopy {
  title: string;
  description: string;
}

interface ErrorLike {
  status?: unknown;
  statusCode?: unknown;
  code?: unknown;
  message?: unknown;
  response?: { status?: unknown };
  cause?: unknown;
}

const OFFLINE_PATTERN =
  /(offline|no internet|internet disconnected|err_internet_disconnected)/i;

const NETWORK_PATTERN =
  /(failed to fetch|networkerror|network request failed|load failed|fetch failed|net::err_|econnrefused|econnreset|etimedout|enotfound|eai_again|getaddrinfo|dns|name not resolved|name_not_resolved|socket hang up)/i;

function messageOf(error: unknown): string {
  if (typeof error === "string") return error;
  if (!error || typeof error !== "object") return "";
  const candidate = (error as ErrorLike).message;
  return typeof candidate === "string" ? candidate : "";
}

function statusFrom(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const candidate = error as ErrorLike;
  const direct = [
    candidate.status,
    candidate.statusCode,
    candidate.response?.status,
  ];
  for (const value of direct) {
    if (typeof value === "number" && value >= 400 && value < 600) return value;
  }
  const match = messageOf(error).match(/\b(?:http\s*)?([45]\d{2})\b/i);
  return match ? Number(match[1]) : null;
}

function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/**
 * Classify a thrown value into an offline, network, HTTP or unknown failure.
 * Offline wins over everything else: when the device has no connection, every
 * request fails the same way and the recovery advice is the same.
 */
export function classifyFailure(
  error: unknown,
  options: ClassifyFailureOptions = {}
): FailureClassification {
  const isOnline = options.isOnline ?? !isBrowserOffline();
  if (!isOnline) {
    return { category: "offline", code: "OFFLINE", status: null };
  }

  const message = messageOf(error);
  if (OFFLINE_PATTERN.test(message)) {
    return { category: "offline", code: "OFFLINE", status: null };
  }

  const status = statusFrom(error);
  if (status !== null) {
    return { category: "http", code: `HTTP ${status}`, status };
  }

  if (NETWORK_PATTERN.test(message)) {
    return { category: "network", code: "NETWORK", status: null };
  }

  return { category: "unknown", code: null, status: null };
}

const FAILURE_COPY: Record<FailureCategory, FailureCopy> = {
  offline: {
    title: "You're offline",
    description:
      "This page needs a connection to load. Your data is safe — reconnect to the internet, then try again.",
  },
  network: {
    title: "Can't reach Delego",
    description:
      "The request didn't get through. Check your connection, then try again.",
  },
  http: {
    title: "Delego couldn't complete that request",
    description:
      "The server ran into a problem. This is usually temporary — wait a moment, then try again.",
  },
  unknown: {
    title: "Couldn't load this widget",
    description:
      "An unexpected error stopped this widget from rendering. Retry to load it again.",
  },
};

/** English copy for a failure category. Localized surfaces translate their own. */
export function failureCopy(category: FailureCategory): FailureCopy {
  return FAILURE_COPY[category];
}
