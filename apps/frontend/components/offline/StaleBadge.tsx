"use client";

import { FAMILY_CONFIG, type QueryFamily } from "../../lib/readModelCache";

export interface StaleBadgeProps {
  family: QueryFamily;
  stale: boolean;
  cachedAt?: number | null;
  ttlMs?: number;
}

function formatAge(cachedAt: number, now: number): string {
  const delta = Math.max(0, now - cachedAt);
  const minutes = Math.round(delta / 60_000);
  if (minutes < 1) return "just now";
  if (minutes === 1) return "1 min ago";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours === 1 ? "1 hr ago" : `${hours} hr ago`;
}

/**
 * Explicit staleness chip for a query family. Always prints the family TTL
 * so airplane-mode cold starts don't pretend the data is fresher than it is.
 */
export function StaleBadge({ family, stale, cachedAt, ttlMs }: StaleBadgeProps) {
  const hasCachedAt =
    typeof cachedAt === "number" && Number.isFinite(cachedAt);
  if (!stale && !hasCachedAt) return null;
  const ttl = ttlMs ?? FAMILY_CONFIG[family].ttlMs;
  const ttlMinutes = Math.max(1, Math.round(ttl / 60_000));
  const age =
    typeof cachedAt === "number" && Number.isFinite(cachedAt)
      ? formatAge(cachedAt, Date.now())
      : null;
  const label = age
    ? stale
      ? `Stale · cached ${age} · TTL ${ttlMinutes}m`
      : `Cached ${age} · TTL ${ttlMinutes}m`
    : `Offline · no cached snapshot · TTL ${ttlMinutes}m`;
  const title = age
    ? `${FAMILY_CONFIG[family].label} last-known-good. Family TTL is ${ttlMinutes} minute(s).`
    : `${FAMILY_CONFIG[family].label} unavailable offline. No cached snapshot is available. Family TTL is ${ttlMinutes} minute(s).`;

  return (
    <span
      className={`stale-badge${stale ? " stale-badge-stale" : ""}`}
      role="status"
      title={title}
    >
      {label}
    </span>
  );
}
