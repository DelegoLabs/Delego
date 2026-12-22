import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DelegationDetailPage from "./page";

const push = vi.hoisted(() => vi.fn());
const replace = vi.hoisted(() => vi.fn());
const revokeDelegation = vi.hoisted(() => vi.fn());
const updateDelegation = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "del-1" }),
  useRouter: () => ({ push, replace, prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("../../../hooks/useDelegations", () => ({
  useDelegations: () => ({
    delegations: [
      {
        id: "del-1",
        userId: "user-1",
        agentId: "agent-1",
        walletId: "wallet-1",
        label: "Shopping",
        status: "active",
        permissionLevel: "AUTO_APPROVE",
        policy: {
          maxPerTransaction: "100",
          maxTotal: "1000",
          allowedMerchants: ["merchant-1"],
          expiresAt: null,
        },
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
      },
    ],
    loading: false,
    updateDelegation,
    revokeDelegation,
  }),
}));

vi.mock("../../../hooks/useOrders", () => ({
  useOrders: () => ({ orders: [] }),
}));

vi.mock("../../../hooks/useEscrows", () => ({
  useEscrows: () => ({ escrows: [] }),
}));

vi.mock("../../../hooks/useCurrency", () => ({
  useCurrency: () => ({ currencyId: "XLM", rate: null }),
}));

vi.mock("../../../components/delegations/ExpiryCountdown", () => ({
  ExpiryCountdown: () => null,
}));
vi.mock("../../../components/delegations/LimitUsageBar", () => ({
  LimitUsageBar: () => null,
}));
vi.mock("../../../components/orders/OrderTable", () => ({
  OrderTable: () => null,
}));
vi.mock("../../../components/escrows/EscrowCard", () => ({
  EscrowCard: () => null,
}));

async function openRevokeDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Revoke" }));
  return screen.getByRole("dialog", { name: "Revoke this delegation?" });
}

describe("Delegation detail revoke confirmation (#1329)", () => {
  beforeEach(() => {
    push.mockClear();
    revokeDelegation.mockReset();
    revokeDelegation.mockResolvedValue(true);
    updateDelegation.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("opens an accessible dialog instead of window.confirm", async () => {
    const confirmSpy = vi.spyOn(window, "confirm");
    const user = userEvent.setup();
    render(<DelegationDetailPage />);

    const dialog = await openRevokeDialog(user);

    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveTextContent(/stops the agent immediately/i);
    expect(revokeDelegation).not.toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it("revokes and navigates after confirmation", async () => {
    const user = userEvent.setup();
    render(<DelegationDetailPage />);

    await openRevokeDialog(user);
    await user.click(screen.getByRole("button", { name: "Revoke delegation" }));

    await waitFor(() => expect(revokeDelegation).toHaveBeenCalledWith("del-1"));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/delegations"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not revoke when the dialog is cancelled", async () => {
    const user = userEvent.setup();
    render(<DelegationDetailPage />);

    await openRevokeDialog(user);
    await user.click(screen.getByRole("button", { name: "Keep delegation" }));

    expect(revokeDelegation).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Revoke" })).toHaveFocus()
    );
  });

  it("does not revoke when Escape dismisses the dialog", async () => {
    const user = userEvent.setup();
    render(<DelegationDetailPage />);

    await openRevokeDialog(user);
    await user.keyboard("{Escape}");

    expect(revokeDelegation).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
