"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  dismissApiUnreachableBanner,
  getApiReachabilitySnapshot,
  subscribeApiReachability,
  type ApiReachabilitySnapshot,
} from "../../lib/apiReachability";
import { isDemoMode } from "../../lib/demoMode";

const SERVER_SNAPSHOT: ApiReachabilitySnapshot = {
  unreachable: false,
  dismissed: false,
};

/**
 * Single dismissible notice surfaced when NEXT_PUBLIC_API_URL is unreachable
 * (#1442), offering a 1-click path into read-only Demo Mode (/demo) instead of
 * leaving every route covered in redundant network error alerts.
 */
export function ApiUnreachableBanner() {
  const [mounted, setMounted] = useState(false);
  const [demoActive, setDemoActive] = useState(false);
  const { unreachable, dismissed } = useSyncExternalStore(
    subscribeApiReachability,
    getApiReachabilitySnapshot,
    () => SERVER_SNAPSHOT
  );

  useEffect(() => {
    setMounted(true);
    setDemoActive(isDemoMode());
  }, []);

  if (!mounted || demoActive || !unreachable || dismissed) {
    return null;
  }

  return (
    <div
      className="api-unreachable-banner"
      role="status"
      aria-live="polite"
      data-testid="api-unreachable-banner"
    >
      <span className="api-unreachable-banner-text">
        <strong>Delego API is unreachable.</strong> Start the backend gateway or
        explore with sample data in Demo Mode.
      </span>
      <div className="api-unreachable-banner-actions">
        <Link href="/demo" className="api-unreachable-banner-cta">
          Launch Demo Mode
        </Link>
        <button
          type="button"
          className="api-unreachable-banner-dismiss"
          onClick={dismissApiUnreachableBanner}
          aria-label="Dismiss API notice"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
