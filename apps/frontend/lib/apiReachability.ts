import { isDemoMode } from "./demoMode";

/**
 * Shared runtime reachability state for the configured Delego API (#1442).
 *
 * When NEXT_PUBLIC_API_URL is unreachable (e.g. local dev without a running
 * backend gateway), data hooks report the network failure here so AppProviders
 * can surface a single dismissible banner offering "Launch Demo Mode" (/demo)
 * instead of rendering redundant per-widget error alerts.
 */

export const API_UNREACHABLE_DISMISSED_KEY = "delego:api-unreachable-dismissed";

export interface ApiReachabilitySnapshot {
  unreachable: boolean;
  dismissed: boolean;
}

const NETWORK_ERROR_PATTERNS = [
  /failed to fetch/i,
  /load failed/i,
  /networkerror/i,
  /network request failed/i,
  /fetch failed/i,
  /err_name_not_resolved/i,
  /net::err_/i,
  /enotfound/i,
  /econnrefused/i,
  /econnreset/i,
  /etimedout/i,
  /eai_again/i,
  /getaddrinfo/i,
  /socket hang up/i,
];

let unreachable = false;
let dismissedMemory: boolean | null = null;
let snapshot: ApiReachabilitySnapshot = { unreachable: false, dismissed: false };
const listeners = new Set<() => void>();

function readDismissedFromStorage(): boolean {
  if (dismissedMemory !== null) return dismissedMemory;
  if (
    typeof window === "undefined" ||
    typeof window.sessionStorage === "undefined"
  ) {
    return false;
  }
  try {
    dismissedMemory =
      window.sessionStorage.getItem(API_UNREACHABLE_DISMISSED_KEY) === "true";
    return dismissedMemory;
  } catch {
    return false;
  }
}

function updateSnapshot(): void {
  const nextUnreachable = !isDemoMode() && unreachable;
  const nextDismissed = readDismissedFromStorage();
  if (
    snapshot.unreachable === nextUnreachable &&
    snapshot.dismissed === nextDismissed
  ) {
    return;
  }
  snapshot = { unreachable: nextUnreachable, dismissed: nextDismissed };
  for (const listener of listeners) {
    listener();
  }
}

/** Returns true when an error represents an unreachable network / DNS / connection failure. */
export function isNetworkFetchError(err: unknown): boolean {
  if (err == null) return false;
  if (
    typeof DOMException !== "undefined" &&
    err instanceof DOMException &&
    err.name === "AbortError"
  ) {
    return false;
  }
  if (err instanceof Error) {
    if (err.name === "AbortError" || err.name === "DemoModeWriteBlockedError") {
      return false;
    }
    if (NETWORK_ERROR_PATTERNS.some((pattern) => pattern.test(err.message))) {
      return true;
    }
    const cause = (err as Error & { cause?: unknown }).cause;
    if (
      cause instanceof Error &&
      NETWORK_ERROR_PATTERNS.some((pattern) => pattern.test(cause.message))
    ) {
      return true;
    }
  }
  return false;
}

export function isApiUnreachable(): boolean {
  if (isDemoMode()) return false;
  return unreachable;
}

export function reportApiUnreachable(): void {
  if (isDemoMode()) return;
  if (unreachable) return;
  unreachable = true;
  updateSnapshot();
}

export function reportApiReachable(): void {
  if (!unreachable) return;
  unreachable = false;
  updateSnapshot();
}

export function dismissApiUnreachableBanner(): void {
  dismissedMemory = true;
  if (
    typeof window !== "undefined" &&
    typeof window.sessionStorage !== "undefined"
  ) {
    try {
      window.sessionStorage.setItem(API_UNREACHABLE_DISMISSED_KEY, "true");
    } catch {
      // Best effort — in-memory dismissal still hides the banner for this render tree.
    }
  }
  updateSnapshot();
}

export function subscribeApiReachability(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getApiReachabilitySnapshot(): ApiReachabilitySnapshot {
  const nextUnreachable = !isDemoMode() && unreachable;
  const nextDismissed = readDismissedFromStorage();
  if (
    snapshot.unreachable !== nextUnreachable ||
    snapshot.dismissed !== nextDismissed
  ) {
    snapshot = { unreachable: nextUnreachable, dismissed: nextDismissed };
  }
  return snapshot;
}

/** Test-only helper to clear reachability and dismissal state between cases. */
export function resetApiReachabilityForTesting(): void {
  unreachable = false;
  dismissedMemory = null;
  if (
    typeof window !== "undefined" &&
    typeof window.sessionStorage !== "undefined"
  ) {
    try {
      window.sessionStorage.removeItem(API_UNREACHABLE_DISMISSED_KEY);
    } catch {
      // no-op
    }
  }
  snapshot = { unreachable: false, dismissed: false };
  for (const listener of listeners) {
    listener();
  }
}
