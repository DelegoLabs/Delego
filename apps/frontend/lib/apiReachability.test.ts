// @vitest-environment jsdom

import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  API_UNREACHABLE_DISMISSED_KEY,
  dismissApiUnreachableBanner,
  getApiReachabilitySnapshot,
  isApiUnreachable,
  isNetworkFetchError,
  reportApiReachable,
  reportApiUnreachable,
  resetApiReachabilityForTesting,
  subscribeApiReachability,
} from "./apiReachability";
import { disableDemoMode, enableDemoMode } from "./demoMode";

describe("lib/apiReachability (#1442)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    disableDemoMode();
    resetApiReachabilityForTesting();
  });

  it("identifies network fetch errors and ignores non-network errors", () => {
    expect(isNetworkFetchError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isNetworkFetchError(new TypeError("Load failed"))).toBe(true);
    expect(isNetworkFetchError(new Error("net::ERR_NAME_NOT_RESOLVED"))).toBe(true);
    expect(isNetworkFetchError(new Error("connect ECONNREFUSED 127.0.0.1:3000"))).toBe(true);

    const abortErr = new DOMException("Aborted", "AbortError");
    expect(isNetworkFetchError(abortErr)).toBe(false);

    const demoWriteErr = new Error("blocked");
    demoWriteErr.name = "DemoModeWriteBlockedError";
    expect(isNetworkFetchError(demoWriteErr)).toBe(false);

    expect(isNetworkFetchError(new Error("HTTP 500 Internal Server Error"))).toBe(false);
    expect(isNetworkFetchError(null)).toBe(false);
  });

  it("tracks unreachable state, notifies subscribers, and resets on recovery", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeApiReachability(listener);

    expect(isApiUnreachable()).toBe(false);
    reportApiUnreachable();
    expect(isApiUnreachable()).toBe(true);
    expect(getApiReachabilitySnapshot()).toEqual({
      unreachable: true,
      dismissed: false,
    });
    expect(listener).toHaveBeenCalledTimes(1);

    // Repeated reports while already unreachable do not spam listeners.
    reportApiUnreachable();
    expect(listener).toHaveBeenCalledTimes(1);

    reportApiReachable();
    expect(isApiUnreachable()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
  });

  it("persists dismissal in sessionStorage", () => {
    reportApiUnreachable();
    dismissApiUnreachableBanner();

    expect(window.sessionStorage.getItem(API_UNREACHABLE_DISMISSED_KEY)).toBe("true");
    expect(getApiReachabilitySnapshot()).toEqual({
      unreachable: true,
      dismissed: true,
    });
  });

  it("ignores unreachable reports while demo mode is active", () => {
    enableDemoMode();
    reportApiUnreachable();

    expect(isApiUnreachable()).toBe(false);
    expect(getApiReachabilitySnapshot().unreachable).toBe(false);
  });
});
