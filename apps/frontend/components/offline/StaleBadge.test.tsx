// @vitest-environment jsdom

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { StaleBadge } from "./StaleBadge";

describe("StaleBadge (#1307)", () => {
  it("renders nothing when fresh and cachedAt is null", () => {
    const { container } = render(
      <StaleBadge family="orders" stale={false} cachedAt={null} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing when fresh and cachedAt is missing", () => {
    const { container } = render(
      <StaleBadge family="orders" stale={false} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the offline fallback when stale and cachedAt is null", () => {
    render(<StaleBadge family="orders" stale cachedAt={null} />);
    const badge = screen.getByRole("status");
    expect(badge).toHaveTextContent("Offline · no cached snapshot · TTL 1m");
    expect(badge).not.toHaveTextContent("unknown");
    expect(badge.className).toContain("stale-badge-stale");
  });

  it("shows the offline fallback when stale and cachedAt is missing", () => {
    render(<StaleBadge family="delegations" stale ttlMs={5 * 60_000} />);
    const badge = screen.getByRole("status");
    expect(badge).toHaveTextContent("Offline · no cached snapshot · TTL 5m");
    expect(badge).not.toHaveTextContent("unknown");
  });

  it("shows the cached age when stale and cachedAt is present", () => {
    render(<StaleBadge family="orders" stale cachedAt={Date.now() - 120_000} />);
    const badge = screen.getByRole("status");
    expect(badge).toHaveTextContent(/^Stale · cached 2 min ago · TTL 1m$/);
  });

  it("shows the cached age when fresh and cachedAt is present", () => {
    render(
      <StaleBadge family="orders" stale={false} cachedAt={Date.now() - 10_000} />
    );
    const badge = screen.getByRole("status");
    expect(badge).toHaveTextContent(/^Cached just now · TTL 1m$/);
  });
});
