import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Delegation } from "@delegolabs/types";
import { DelegationCard } from "./DelegationCard";

vi.mock("../../hooks/useCurrency", () => ({
  useCurrency: () => ({
    currencyId: "XLM",
    rate: { xlmUsdRate: 0.12 },
  }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ prefetch: vi.fn() }),
}));

const NOW = new Date("2026-12-23T12:00:00.000Z").getTime();
const HOUR_MS = 60 * 60 * 1000;

function buildDelegation(overrides: Partial<Delegation> = {}): Delegation {
  return {
    id: "delegation-1",
    userId: "user-1",
    agentId: "agent-abc-123",
    walletId: "wallet-1",
    label: "Shopping agent",
    status: "active",
    permissionLevel: "AUTO_APPROVE",
    policy: {
      maxPerTransaction: 10000000n,
      maxTotal: 100000000n,
      allowedMerchants: [],
      expiresAt: null,
    },
    createdAt: new Date(NOW - HOUR_MS).toISOString(),
    updatedAt: new Date(NOW - HOUR_MS).toISOString(),
    ...overrides,
  };
}

describe("DelegationCard", () => {
  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(NOW);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders a copy button that copies the agent ID", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(
      <DelegationCard
        delegation={buildDelegation()}
        onUpdate={vi.fn()}
        onRevoke={vi.fn()}
      />
    );

    const copyButton = screen.getByRole("button", {
      name: /copy agent id/i,
    });
    expect(copyButton).toBeInTheDocument();
    expect(copyButton).toHaveTextContent("Copy");

    await user.click(copyButton);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith("agent-abc-123");
    });
    expect(copyButton).toHaveTextContent("Copied");
  });

  it("shows the warning badge when expiry is within 24 hours", () => {
    render(
      <DelegationCard
        delegation={buildDelegation({
          policy: {
            maxPerTransaction: 10000000n,
            maxTotal: 100000000n,
            allowedMerchants: [],
            expiresAt: new Date(NOW + 23 * HOUR_MS).toISOString(),
          },
        })}
        onUpdate={vi.fn()}
        onRevoke={vi.fn()}
      />
    );

    const badge = screen.getByTestId("expiry-warning-badge");
    expect(badge).toHaveTextContent("Expiring within 24h");
  });

  it("does not show the warning badge when expiry is more than 24 hours away", () => {
    render(
      <DelegationCard
        delegation={buildDelegation({
          policy: {
            maxPerTransaction: 10000000n,
            maxTotal: 100000000n,
            allowedMerchants: [],
            expiresAt: new Date(NOW + 25 * HOUR_MS).toISOString(),
          },
        })}
        onUpdate={vi.fn()}
        onRevoke={vi.fn()}
      />
    );

    expect(screen.queryByTestId("expiry-warning-badge")).not.toBeInTheDocument();
  });

  it("does not show the warning badge when expiry is already in the past", () => {
    render(
      <DelegationCard
        delegation={buildDelegation({
          policy: {
            maxPerTransaction: 10000000n,
            maxTotal: 100000000n,
            allowedMerchants: [],
            expiresAt: new Date(NOW - HOUR_MS).toISOString(),
          },
        })}
        onUpdate={vi.fn()}
        onRevoke={vi.fn()}
      />
    );

    expect(screen.queryByTestId("expiry-warning-badge")).not.toBeInTheDocument();
  });

  it("does not show the warning badge when there is no expiry date", () => {
    render(
      <DelegationCard
        delegation={buildDelegation()}
        onUpdate={vi.fn()}
        onRevoke={vi.fn()}
      />
    );

    expect(screen.queryByTestId("expiry-warning-badge")).not.toBeInTheDocument();
  });

  it("does not show the warning badge on expired or revoked delegations", () => {
    const expiresAt = new Date(NOW + 2 * HOUR_MS).toISOString();

    const { rerender } = render(
      <DelegationCard
        delegation={buildDelegation({
          status: "expired",
          policy: {
            maxPerTransaction: 10000000n,
            maxTotal: 100000000n,
            allowedMerchants: [],
            expiresAt,
          },
        })}
        onUpdate={vi.fn()}
        onRevoke={vi.fn()}
      />
    );

    expect(screen.queryByTestId("expiry-warning-badge")).not.toBeInTheDocument();

    rerender(
      <DelegationCard
        delegation={buildDelegation({
          status: "revoked",
          policy: {
            maxPerTransaction: 10000000n,
            maxTotal: 100000000n,
            allowedMerchants: [],
            expiresAt,
          },
        })}
        onUpdate={vi.fn()}
        onRevoke={vi.fn()}
      />
    );

    expect(screen.queryByTestId("expiry-warning-badge")).not.toBeInTheDocument();
  });
});
