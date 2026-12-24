"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Button, Card } from "@delegolabs/ui";
import {
  clearCachedReads,
  listCachedReads,
  type CachedRead,
} from "../../lib/offlineCache";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Formats a date as a locale-aware relative or short timestamp.
 * Uses the active locale from the browser or falls back to 'en'.
 */
function formatCachedTime(date: Date, locale: string): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) {
    return "Just now";
  }
  if (diffMins < 60) {
    return `${diffMins}m ago`;
  }
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }
  if (diffDays < 7) {
    return `${diffDays}d ago`;
  }
  return date.toLocaleDateString(locale, { month: "short", day: "numeric" });
}

/**
 * Branded offline fallback — the service worker serves this for any
 * navigation that fails with no cached copy of its own (see
 * handleNavigate in public/sw.js). Lists what's still available to read
 * from Cache Storage so "offline" isn't a dead end.
 */
export default function OfflinePage() {
  const t = useTranslations("offline.page");
  const tCommon = useTranslations("common");
  const [reads, setReads] = useState<CachedRead[] | null>(null);
  const [clearing, setClearing] = useState(false);
  const [cleared, setCleared] = useState(false);

  const refreshReads = useCallback(() => listCachedReads().then(setReads), []);

  useEffect(() => {
    void refreshReads();
  }, [refreshReads]);

  const handleClear = async () => {
    if (typeof window !== "undefined") {
      const confirmed = window.confirm(t("clearConfirm"));
      if (!confirmed) return;
    }

    setClearing(true);
    setCleared(false);
    try {
      await clearCachedReads();
      await refreshReads();
      setCleared(true);
    } finally {
      setClearing(false);
    }
  };

  const locale = typeof navigator !== "undefined" ? navigator.language : "en";
  const totalBytes = (reads ?? []).reduce((sum, read) => sum + read.sizeBytes, 0);

  return (
    <div className="settings-page">
      <header className="header">
        <h1>{t("title")}</h1>
        <p>{t("description")}</p>
      </header>

      <Card title={t("availableTitle")}>
        {reads === null ? (
          <p>{t("checking")}</p>
        ) : reads.length === 0 ? (
          <p>{t("empty")}</p>
        ) : (
          <>
            <p className="offline-cache-size" data-testid="offline-cache-size">
              {t("sizeSummary", {
                count: reads.length,
                size: formatBytes(totalBytes),
              })}
            </p>
            <ul className="offline-cached-list">
              {reads.map((read) => (
                <li key={read.url}>
                  <Link
                    href={read.url}
                    className="offline-cached-link"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.25rem",
                      padding: "0.5rem",
                      borderRadius: "0.375rem",
                      textDecoration: "none",
                      color: "inherit",
                      transition: "background-color 0.15s ease",
                    }}
                  >
                    <span className="offline-cached-label">{read.label}</span>
                    <span
                      className="offline-cached-meta"
                      style={{ fontSize: "0.75rem", color: "#6b7280" }}
                    >
                      {read.cachedAt && (
                        <span className="offline-cached-time">
                          {t("savedAt", {
                            time: formatCachedTime(read.cachedAt, locale),
                          })}{" "}
                          ·{" "}
                        </span>
                      )}
                      <span className="offline-cached-size">
                        {formatBytes(read.sizeBytes)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        {cleared && (
          <p className="offline-cleared-status" role="status">
            {t("cleared")}
          </p>
        )}

        <Button
          variant="secondary"
          onClick={handleClear}
          disabled={clearing || (reads !== null && reads.length === 0)}
        >
          {clearing ? t("clearing") : t("clearButton")}
        </Button>
      </Card>

      <Button onClick={() => window.location.reload()}>
        {tCommon("tryAgain")}
      </Button>
    </div>
  );
}
