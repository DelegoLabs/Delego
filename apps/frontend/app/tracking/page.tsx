"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button, EmptyState, TrackingIcon } from "@delegolabs/ui";
import type { PackageTrackingInfo } from "@delegolabs/types";
import { useOrders } from "../../hooks/useOrders";
import { isDelayed, isTerminal } from "../../lib/orders";
import { OrderTrackingCard } from "../../components/orders/OrderTrackingCard";

/** How often to re-fetch orders for near-real-time status updates. */
const POLL_INTERVAL_MS = 15_000;

function formatUpdated(date: Date | null, locale: string): string {
  if (!date) return "—";
  return date.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/**
 * Collect every unique carrier name appearing across all packages in the
 * given order list, returned in sorted order. Orders without packages are
 * represented by the synthetic "No carrier" label so they still appear when
 * no carrier filter is active.
 */
function collectCarriers(orders: ReturnType<typeof useOrders>["orders"]): string[] {
  const carriers = new Set<string>();
  for (const order of orders) {
    const packages: PackageTrackingInfo[] = order.packages ?? [];
    for (const pkg of packages) {
      if (pkg.carrierName) carriers.add(pkg.carrierName);
    }
  }
  return [...carriers].sort();
}

/** Order tracking dashboard with live-polling status timelines. */
export default function TrackingPage() {
  const t = useTranslations("tracking");
  const locale = useLocale();
  const [paused, setPaused] = useState(false);
  const [selectedCarriers, setSelectedCarriers] = useState<Set<string>>(
    new Set()
  );
  const { orders, loading, error, lastUpdated, refresh } = useOrders({
    // Pass undefined when paused so the hook clears the interval.
    pollIntervalMs: paused ? undefined : POLL_INTERVAL_MS,
  });

  const [showCompleted, setShowCompleted] = useState(false);
  const [onlyDelayed, setOnlyDelayed] = useState(false);
  const [secondsUntilRefresh, setSecondsUntilRefresh] = useState(
    Math.round(POLL_INTERVAL_MS / 1000)
  );

  useEffect(() => {
    if (paused) return;

    const updateCountdown = () => {
      if (!lastUpdated) {
        setSecondsUntilRefresh(Math.round(POLL_INTERVAL_MS / 1000));
        return;
      }
      const elapsed = Date.now() - lastUpdated.getTime();
      const remaining = POLL_INTERVAL_MS - (elapsed % POLL_INTERVAL_MS);
      setSecondsUntilRefresh(Math.max(0, Math.ceil(remaining / 1000)));
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [paused, lastUpdated]);

  const pollSeconds = POLL_INTERVAL_MS / 1000;
  const countdownProgress = Math.min(
    1,
    Math.max(0, secondsUntilRefresh / pollSeconds)
  );
  const ringRadius = 8;
  const ringCircumference = 2 * Math.PI * ringRadius;

  const carriers = useMemo(() => collectCarriers(orders), [orders]);

  /** Toggle a carrier in/out of the active filter set. */
  function toggleCarrier(carrier: string) {
    setSelectedCarriers((prev) => {
      const next = new Set(prev);
      if (next.has(carrier)) {
        next.delete(carrier);
      } else {
        next.add(carrier);
      }
      return next;
    });
  }

  /**
   * Whether an order passes the current carrier filter.
   * When no carriers are selected the filter is inactive and every order passes.
   */
  function matchesCarrierFilter(
    order: ReturnType<typeof useOrders>["orders"][number]
  ): boolean {
    if (selectedCarriers.size === 0) return true;
    const packages: PackageTrackingInfo[] = order.packages ?? [];
    if (packages.length === 0) return false;
    return packages.some(
      (pkg: PackageTrackingInfo) =>
        Boolean(pkg.carrierName) && selectedCarriers.has(pkg.carrierName)
    );
  }

  const { active, completed } = useMemo(() => {
    const delayedFilter = (order: ReturnType<typeof useOrders>["orders"][number]) =>
      !onlyDelayed || isDelayed(order);
    const active = orders
      .filter((order) => !isTerminal(order))
      .filter(delayedFilter)
      .filter(matchesCarrierFilter);
    const completed = onlyDelayed
      ? []
      : orders
          .filter((order) => isTerminal(order))
          .filter(matchesCarrierFilter);
    return { active, completed };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, selectedCarriers, onlyDelayed]);

  return (
    <div className="settings-page">
      <header className="header">
        <h1>{t("title")}</h1>
        <p>{t("subtitle")}</p>
      </header>

      <div className="tracking-toolbar">
        {paused ? (
          <span
            className="tracking-live tracking-live--paused"
            aria-live="polite"
          >
            <span className="tracking-live-dot" aria-hidden="true" />
            Paused · last updated {formatUpdated(lastUpdated, locale)}
          </span>
        ) : (
          <span className="tracking-live" aria-live="polite">
            <span className="tracking-live-dot" aria-hidden="true" />
            Live · updated {formatUpdated(lastUpdated, locale)}
          </span>
        )}

        {!paused && (
          <span
            className="tracking-refresh-countdown"
            data-testid="refresh-countdown"
            role="timer"
            aria-label={t("refreshCountdownAriaLabel", {
              seconds: secondsUntilRefresh,
            })}
            title={t("nextRefreshIn", { seconds: secondsUntilRefresh })}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 20 20"
              aria-hidden="true"
              className="tracking-countdown-ring"
            >
              <circle
                cx="10"
                cy="10"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.2"
                strokeWidth="2"
              />
              <circle
                cx="10"
                cy="10"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={
                  ringCircumference * (1 - countdownProgress)
                }
                transform="rotate(-90 10 10)"
              />
            </svg>
            <span aria-hidden="true" className="tracking-countdown-text">
              {t("nextRefreshIn", { seconds: secondsUntilRefresh })}
            </span>
          </span>
        )}

        <div className="tracking-toolbar-actions">
          <button
            type="button"
            className={`tracking-carrier-chip${onlyDelayed ? " tracking-carrier-chip--active" : ""}`}
            aria-pressed={onlyDelayed}
            data-testid="delayed-filter-chip"
            onClick={() => setOnlyDelayed((v) => !v)}
          >
            {t("onlyDelayed")}
          </button>

          <Button
            variant="secondary"
            onClick={() => setPaused((v) => !v)}
            aria-pressed={paused}
            ariaLabel={paused ? "Resume live updates" : "Pause live updates"}
          >
            {paused ? "Resume live updates" : "Pause live updates"}
          </Button>

          <Button
            variant="secondary"
            onClick={() => refresh()}
            ariaLabel="Refresh now"
          >
            Refresh
          </Button>
        </div>
      </div>

      {carriers.length > 0 && (
        <div
          className="tracking-carrier-filters"
          role="group"
          aria-label="Filter by carrier"
        >
          {carriers.map((carrier) => {
            const active = selectedCarriers.has(carrier);
            return (
              <button
                key={carrier}
                type="button"
                role="checkbox"
                aria-checked={active}
                onClick={() => toggleCarrier(carrier)}
                className={`tracking-carrier-chip${active ? " tracking-carrier-chip--active" : ""}`}
                data-testid={`carrier-chip-${carrier}`}
              >
                {carrier}
              </button>
            );
          })}
          {selectedCarriers.size > 0 && (
            <button
              type="button"
              className="tracking-carrier-chip-clear"
              onClick={() => setSelectedCarriers(new Set())}
              aria-label="Clear carrier filter"
            >
              Clear filter
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="settings-status error" role="alert">
          {error}
        </div>
      )}

      {loading && orders.length === 0 ? (
        <section className="grid">
          <div className="card skeleton">
            <div className="skeleton-title" />
            <div className="skeleton-text" />
            <div className="skeleton-text" />
          </div>
          <div className="card skeleton">
            <div className="skeleton-title" />
            <div className="skeleton-text" />
            <div className="skeleton-text" />
          </div>
        </section>
      ) : active.length === 0 ? (
        <EmptyState
          icon={<TrackingIcon size={28} />}
          title={
            onlyDelayed
              ? t("delayedEmpty")
              : selectedCarriers.size > 0
                ? "No in-flight orders match the selected carrier."
                : t("empty")
          }
          description={
            onlyDelayed
              ? "Turn off the delayed filter to see all in-flight orders."
              : selectedCarriers.size > 0
                ? "Try a different carrier or clear the filter."
                : "In-flight orders will appear here as they move through delivery."
          }
          primaryAction={
            onlyDelayed
              ? {
                  label: "Show all orders",
                  onClick: () => {
                    setOnlyDelayed(false);
                    setSelectedCarriers(new Set());
                  },
                }
              : selectedCarriers.size > 0
                ? {
                    label: "Clear filter",
                    onClick: () => setSelectedCarriers(new Set()),
                  }
                : { label: "View all orders", href: "/orders" }
          }
        />
      ) : (
        <div className="grid">
          {active.map((order) => (
            <OrderTrackingCard key={order.id} order={order} />
          ))}
        </div>
      )}

      {completed.length > 0 && (
        <section className="tracking-completed">
          <div className="form-actions">
            <Button
              variant="ghost"
              onClick={() => setShowCompleted((v) => !v)}
              aria-expanded={showCompleted}
            >
              {showCompleted
                ? t("hideCompleted", { count: completed.length })
                : t("showCompleted", { count: completed.length })}
            </Button>
          </div>
          {showCompleted && (
            <div className="grid">
              {completed.map((order) => (
                <OrderTrackingCard key={order.id} order={order} />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
