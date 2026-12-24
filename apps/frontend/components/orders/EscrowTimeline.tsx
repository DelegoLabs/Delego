"use client";

import type { Order, PackageTrackingInfo } from "@delegolabs/types";
import { ORDER_LIFECYCLE, isTerminal, orderStatusLabel, lifecycleIndex } from "../../lib/orders";

export interface EscrowTimelineProps {
  order: Order;
}

type StepTone = "completed" | "current" | "pending" | "failed";

interface TimelineStep {
  status: string;
  label: string;
  tone: StepTone;
  timestamp?: string;
}

function formatTimestamp(value?: Date | string | null): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function toneIcon(tone: StepTone): string {
  switch (tone) {
    case "completed":
      return "✓";
    case "current":
      return "●";
    case "failed":
      return "✗";
    case "pending":
    default:
      return "○";
  }
}

function buildSteps(order: Order): TimelineStep[] {
  const currentIndex = lifecycleIndex(order.status);
  const isTerminalOrder = isTerminal(order);
  const isOffPath = currentIndex === -1;

  if (isOffPath) {
    // Cancelled / disputed — show creation step + terminal step.
    return [
      {
        status: "draft",
        label: orderStatusLabel("draft"),
        tone: "completed",
        timestamp: formatTimestamp(order.createdAt),
      },
      {
        status: order.status,
        label: orderStatusLabel(order.status),
        tone: "failed",
        timestamp: formatTimestamp(order.updatedAt),
      },
    ];
  }

  return ORDER_LIFECYCLE.map((step, index) => {
    if (index < currentIndex) {
      return {
        status: step,
        label: orderStatusLabel(step),
        tone: "completed" as StepTone,
        timestamp: formatTimestamp(order.createdAt),
      };
    }
    if (index === currentIndex) {
      return {
        status: step,
        label: orderStatusLabel(step),
        tone: isTerminalOrder ? "completed" : "current",
        timestamp: formatTimestamp(order.updatedAt),
      };
    }
    return {
      status: step,
      label: orderStatusLabel(step),
      tone: "pending" as StepTone,
      timestamp: undefined,
    };
  });
}

function ShipmentSection({ packages }: { packages: PackageTrackingInfo[] }) {
  if (!packages || packages.length === 0) return null;

  return (
    <section className="escrow-timeline-shipment" aria-label="Shipment details">
      <h3 className="escrow-timeline-section-heading">Shipment Receipt</h3>
      {packages.map((pkg) => {
        const latestEvent = pkg.events[pkg.events.length - 1];
        return (
          <div key={pkg.packageId} className="escrow-timeline-package">
            <dl className="escrow-timeline-pkg-meta">
              <div className="escrow-timeline-pkg-row">
                <dt>Carrier</dt>
                <dd>{pkg.carrierName}</dd>
              </div>
              <div className="escrow-timeline-pkg-row">
                <dt>Tracking #</dt>
                <dd className="escrow-timeline-mono">{pkg.trackingNumber}</dd>
              </div>
              <div className="escrow-timeline-pkg-row">
                <dt>Status</dt>
                <dd>{pkg.status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</dd>
              </div>
              {pkg.estimatedDelivery && (
                <div className="escrow-timeline-pkg-row">
                  <dt>Estimated delivery</dt>
                  <dd>{formatTimestamp(pkg.estimatedDelivery)}</dd>
                </div>
              )}
            </dl>
            {latestEvent && (
              <p className="escrow-timeline-pkg-last-event">
                Last update: {latestEvent.description} — {latestEvent.location} (
                {formatTimestamp(latestEvent.timestamp)})
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
}

/**
 * Printable step-by-step escrow lifecycle + shipment receipt for an order.
 * Always visible on screen but optimised for @media print — navigation chrome
 * hides itself via the .no-print class and this panel expands to fill the page.
 */
export function EscrowTimeline({ order }: EscrowTimelineProps) {
  const steps = buildSteps(order);
  const hasEscrow = !!order.escrowContractId;

  return (
    <section
      className="escrow-timeline"
      aria-label={`Escrow and fulfilment timeline for order ${order.id}`}
    >
      {/* Print-only header — hidden on screen */}
      <div className="escrow-timeline-print-header print-only">
        <p className="escrow-timeline-print-brand">Delego</p>
        <h1 className="escrow-timeline-print-title">Order &amp; Escrow Receipt</h1>
        <p className="escrow-timeline-print-subtitle">
          Printed {formatTimestamp(new Date())}
        </p>
      </div>

      <h2 className="escrow-timeline-heading">Escrow &amp; Fulfilment Timeline</h2>

      {/* Escrow hash — the key piece of financial/accounting proof */}
      <dl className="escrow-timeline-meta">
        <div className="escrow-timeline-meta-row">
          <dt>Order ID</dt>
          <dd className="escrow-timeline-mono">{order.id}</dd>
        </div>
        <div className="escrow-timeline-meta-row">
          <dt>Escrow contract</dt>
          <dd className="escrow-timeline-mono escrow-timeline-hash">
            {hasEscrow ? order.escrowContractId : "Not yet escrowed"}
          </dd>
        </div>
        {order.delegationId && (
          <div className="escrow-timeline-meta-row">
            <dt>Delegation ID</dt>
            <dd className="escrow-timeline-mono">{order.delegationId}</dd>
          </div>
        )}
        <div className="escrow-timeline-meta-row">
          <dt>Merchant</dt>
          <dd>{order.merchantId ?? "—"}</dd>
        </div>
        <div className="escrow-timeline-meta-row">
          <dt>Placed</dt>
          <dd>{formatTimestamp(order.createdAt)}</dd>
        </div>
        <div className="escrow-timeline-meta-row">
          <dt>Last updated</dt>
          <dd>{formatTimestamp(order.updatedAt)}</dd>
        </div>
      </dl>

      {/* Step-by-step lifecycle */}
      <ol className="escrow-timeline-steps" aria-label="Order lifecycle steps">
        {steps.map((step, index) => (
          <li
            key={step.status}
            className={`escrow-timeline-step escrow-timeline-step--${step.tone}`}
            aria-current={step.tone === "current" ? "step" : undefined}
          >
            {/* Connector line above first step is handled by CSS */}
            <span className="escrow-timeline-step-icon" aria-hidden="true">
              {toneIcon(step.tone)}
            </span>
            <div className="escrow-timeline-step-body">
              <span className="escrow-timeline-step-label">
                {index + 1}. {step.label}
              </span>
              {step.timestamp && (
                <time className="escrow-timeline-step-time">
                  {step.timestamp}
                </time>
              )}
            </div>
          </li>
        ))}
      </ol>

      {/* Shipment tracking receipt */}
      {order.packages && order.packages.length > 0 && (
        <ShipmentSection packages={order.packages} />
      )}

      {/* Print footer */}
      <p className="escrow-timeline-print-footer print-only">
        This receipt was generated by Delego. Order ID: {order.id}
      </p>
    </section>
  );
}
