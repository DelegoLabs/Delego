import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { TokenAllowancesCard } from "./TokenAllowancesCard";
import type { TokenAllowanceEntry } from "@delegolabs/types";

const mockAllowances: TokenAllowanceEntry[] = [
  {
    tokenAddress: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
    tokenSymbol: "USDC",
    spenderAddress: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4",
    spenderLabel: "Escrow Contract",
    allowedAmountStroops: "50000000",
    expirationLedger: 123456,
  },
];

const mockRevokeAllowance = vi.fn();
const mockRefetch = vi.fn();
const mockAddNotification = vi.fn();

const messages = {
  tokenAllowances: {
    title: "Token Allowances",
    loading: "Loading allowances...",
    error: "Failed to load allowances",
    empty: "No active allowances",
    emptyDescription: "You haven't granted any token allowances yet.",
    spender: "Spender",
    token: "Token",
    amount: "Amount",
    expires: "Expires",
    actions: "Actions",
    revoke: "Revoke",
    revoking: "Revoking...",
    unlimited: "Unlimited",
    expired: "Expired",
    ledger: "Ledger {ledger}",
  },
};

function renderCard(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      {ui}
    </NextIntlClientProvider>
  );
}

vi.mock("../../hooks/useNetwork", () => ({
  useNetwork: vi.fn(() => ({
    network: {
      id: "testnet",
      label: "Testnet",
      shortLabel: "TEST",
      freighterNetwork: "TESTNET",
      networkPassphrase: "Test SDF Network ; September 2015",
      horizonUrl: "https://horizon-testnet.stellar.org",
      sorobanRpcUrl: "https://soroban-testnet.stellar.org",
      isLive: false,
    },
  })),
}));

vi.mock("../../hooks/useNotifications", () => ({
  useNotifications: vi.fn(() => ({
    add: mockAddNotification,
  })),
}));

vi.mock("./useTokenAllowances", () => ({
  useTokenAllowances: vi.fn(() => ({
    allowances: mockAllowances,
    loading: false,
    error: null,
    revokingSpender: null,
    revokeAllowance: mockRevokeAllowance,
    refetch: mockRefetch,
  })),
}));

describe("TokenAllowancesCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not render when wallet is not connected", () => {
    const { container } = renderCard(
      <TokenAllowancesCard address={null} isConnected={false} />
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders allowances card with table when connected", () => {
    renderCard(
      <TokenAllowancesCard
        address="GABC1234567890123456789012345678901234567890123456789012"
        isConnected={true}
      />
    );

    expect(screen.getByText("Token Allowances")).toBeInTheDocument();
    expect(screen.getByText("Escrow Contract")).toBeInTheDocument();
    expect(screen.getByText("5 USDC")).toBeInTheDocument();
  });

  it("calls revokeAllowance and shows success notification on 1-click Revoke", async () => {
    mockRevokeAllowance.mockResolvedValueOnce(undefined);

    renderCard(
      <TokenAllowancesCard
        address="GABC1234567890123456789012345678901234567890123456789012"
        isConnected={true}
      />
    );

    const revokeBtn = screen.getByTestId(
      `revoke-btn-${mockAllowances[0].spenderAddress}`
    );
    fireEvent.click(revokeBtn);

    await waitFor(() => {
      expect(mockRevokeAllowance).toHaveBeenCalledTimes(1);
      expect(mockRevokeAllowance).toHaveBeenCalledWith(mockAllowances[0]);
    });

    expect(mockAddNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "success",
        title: "Allowance Revoked",
      })
    );
  });

  it("shows error notification when revocation fails", async () => {
    mockRevokeAllowance.mockRejectedValueOnce(new Error("Transaction rejected"));

    renderCard(
      <TokenAllowancesCard
        address="GABC1234567890123456789012345678901234567890123456789012"
        isConnected={true}
      />
    );

    const revokeBtn = screen.getByTestId(
      `revoke-btn-${mockAllowances[0].spenderAddress}`
    );
    fireEvent.click(revokeBtn);

    await waitFor(() => {
      expect(mockAddNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "error",
          title: "Revocation Failed",
        })
      );
    });
  });
});
