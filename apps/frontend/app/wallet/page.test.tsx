/**
 * Wallet page — edge-case render tests (#899)
 *
 * Verifies the page does not throw when the wallet is disconnected,
 * during a session switch (address becomes null), or while balances
 * are loading from Horizon.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import WalletPage from "./page";
import messages from "../../messages/en.json";

// ── Stable stubs (overridden per-test where needed) ──────────────────────────

vi.mock("../../hooks/useWallet", () => ({
  useWallet: vi.fn(() => ({
    status: "disconnected",
    address: null,
    network: null,
    networkPassphrase: null,
    error: null,
    toast: null,
  })),
}));

vi.mock("../../hooks/useNetwork", () => {
  // A stable object is required: TokenAllowancesCard's fetch callback depends
  // on `network`, so a fresh literal per render would re-run its effect forever.
  const network = {
    horizonUrl: "https://horizon-testnet.stellar.org",
    isLive: false,
  };
  return { useNetwork: vi.fn(() => ({ network })) };
});

vi.mock("../../hooks/useBalanceHistory", () => ({
  useBalanceHistory: vi.fn(() => ({
    balances: [],
    series: [],
    status: "idle",
    isUnfunded: false,
    accountNotFound: false,
    refetch: vi.fn(),
  })),
}));

vi.mock("../../hooks/usePaymentStream", () => ({
  usePaymentStream: vi.fn(() => ({
    status: "idle",
    latestPayment: null,
    error: null,
  })),
}));

vi.mock("../../hooks/useAudioNotifications", () => ({
  useAudioNotifications: vi.fn(() => ({ playChime: vi.fn() })),
}));

vi.mock("../../hooks/useFriendbot", () => ({
  useFriendbot: vi.fn(() => ({
    state: { status: "idle", cooldownSecondsRemaining: 0 },
    fund: vi.fn(),
    initForAddress: vi.fn(),
  })),
}));

vi.mock("../../hooks/useNotifications", () => ({
  useNotifications: vi.fn(() => ({ add: vi.fn() })),
}));

vi.mock("../../hooks/useDemoModeGuard", () => ({
  useDemoModeGuard: vi.fn(() => ({
    isDemoMode: false,
    guard: (fn: (...a: unknown[]) => unknown) => fn,
  })),
  DEMO_MODE_BLOCKED_MESSAGE: "Demo mode is read-only.",
}));

vi.mock("../../hooks/useOnlineStatus", () => ({
  useOnlineStatus: vi.fn(() => ({
    connectionStatus: "online",
    cachedOrdersCount: 0,
    lastSyncedAt: null,
    disabledProps: {},
  })),
  OFFLINE_BLOCKED_MESSAGE: "You're offline \u2014 reconnect to continue.",
}));

// Stub heavy UI components that don't need to render in these unit tests
vi.mock("../../components/wallet/WalletConnectButton", () => ({
  WalletConnectButton: () => null,
}));
vi.mock("../../components/wallet/FeeTierField", () => ({
  FeeTierField: () => null,
}));
vi.mock("../../components/wallet/PasskeyRegisterModal", () => ({
  PasskeyRegisterModal: () => null,
}));
vi.mock("../../components/wallet/FriendbotModal", () => ({
  FriendbotModal: () => null,
}));
vi.mock("../../components/wallet/BalanceSparkline", () => ({
  BalanceSparkline: () => null,
}));
vi.mock("../../hooks/useTomlCache", () => ({
  useTomlCache: () => ({
    getIssuerDomain: (issuer: string) =>
      issuer === "GUSDC" ? "centre.io" : "circle.com",
    loading: false,
  }),
}));

vi.mock("../../lib/anchor/sep24", async () => {
  const actual = await vi.importActual<typeof import("../../lib/anchor/sep24")>(
    "../../lib/anchor/sep24"
  );
  return {
    ...actual,
    initiateSep24Transfer: vi.fn(),
    verifySep24Transaction: vi.fn(),
  };
});
vi.mock("../../components/wallet/TokenAllowancesCard", () => ({
  TokenAllowancesCard: () => null,
}));
vi.mock("../../components/wallet/CopyButton", () => ({
  CopyButton: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("../../components/wallet/TokenAllowancesCard", () => ({
  TokenAllowancesCard: () => null,
}));
vi.mock("../../components/wallet/TransactionHistoryCard", () => ({
  TransactionHistoryCard: () => (
    <section aria-label="Recent Transactions">Recent Transactions</section>
  ),
}));
vi.mock("../../components/wallet/ReceiveQRModal", () => ({
  ReceiveQRModal: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? (
      <div role="dialog" aria-label="Receive payment">
        Receive payment
      </div>
    ) : null,
}));

// ── Tests ─────────────────────────────────────────────────────────────────────

import { useWallet } from "../../hooks/useWallet";
import { useBalanceHistory } from "../../hooks/useBalanceHistory";
import { useNotifications } from "../../hooks/useNotifications";
import { useDemoModeGuard } from "../../hooks/useDemoModeGuard";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";
import {
  initiateSep24Transfer,
  verifySep24Transaction,
} from "../../lib/anchor/sep24";

function renderPage() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <WalletPage />
    </NextIntlClientProvider>
  );
}

describe("WalletPage — null-safety and loading states (#899)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // restore safe defaults
    (useWallet as ReturnType<typeof vi.fn>).mockReturnValue({
      status: "disconnected",
      address: null,
      network: null,
      networkPassphrase: null,
      error: null,
      toast: null,
    });
    (useBalanceHistory as ReturnType<typeof vi.fn>).mockReturnValue({
      balances: [],
      series: [],
      status: "idle",
      isUnfunded: false,
      accountNotFound: false,
      refetch: vi.fn(),
    });
  });

  it("renders without throwing when wallet is disconnected (address is null)", () => {
    expect(() => renderPage()).not.toThrow();
  });

  it("renders the disconnected status badge", () => {
    renderPage();
    expect(screen.getByText("Not connected")).toBeInTheDocument();
  });

  it("does not render the balance card while disconnected", () => {
    renderPage();
    expect(screen.queryByText("Balance History & Asset Breakdown")).toBeNull();
  });

  it("shows the skeleton while balances are loading", () => {
    (useWallet as ReturnType<typeof vi.fn>).mockReturnValue({
      status: "connected",
      address: "GABC1234",
      network: "testnet",
      networkPassphrase: "Test SDF Network ; September 2015",
      error: null,
      toast: null,
    });
    (useBalanceHistory as ReturnType<typeof vi.fn>).mockReturnValue({
      balances: [],
      series: [],
      status: "loading",
      isUnfunded: false,
      accountNotFound: false,
      refetch: vi.fn(),
    });

    const { container } = renderPage();
    expect(container.querySelector(".skeleton-form")).not.toBeNull();
  });

  it("shows the zero state when account is unfunded on testnet", () => {
    (useWallet as ReturnType<typeof vi.fn>).mockReturnValue({
      status: "connected",
      address: "GABC1234",
      network: "testnet",
      networkPassphrase: "Test SDF Network ; September 2015",
      error: null,
      toast: null,
    });
    (useBalanceHistory as ReturnType<typeof vi.fn>).mockReturnValue({
      balances: [],
      series: [],
      status: "idle",
      isUnfunded: true,
      accountNotFound: false,
      refetch: vi.fn(),
    });

    renderPage();
    expect(screen.getByText("Fund your testnet account")).toBeInTheDocument();
  });

  it("renders the receive button and transaction history when connected", () => {
    (useWallet as ReturnType<typeof vi.fn>).mockReturnValue({
      status: "connected",
      address: "GABC1234",
      network: "testnet",
      networkPassphrase: "Test SDF Network ; September 2015",
      error: null,
      toast: null,
    });
    (useBalanceHistory as ReturnType<typeof vi.fn>).mockReturnValue({
      balances: [],
      series: [],
      status: "idle",
      isUnfunded: false,
      accountNotFound: false,
      refetch: vi.fn(),
    });

    render(<WalletPage />);

    expect(
      screen.getByRole("button", { name: /receive \/ show qr/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Recent Transactions" })
    ).toBeInTheDocument();
  });

  it("opens the receive modal from the wallet page", () => {
    (useWallet as ReturnType<typeof vi.fn>).mockReturnValue({
      status: "connected",
      address: "GABC1234",
      network: "testnet",
      networkPassphrase: "Test SDF Network ; September 2015",
      error: null,
      toast: null,
    });
    (useBalanceHistory as ReturnType<typeof vi.fn>).mockReturnValue({
      balances: [],
      series: [],
      status: "idle",
      isUnfunded: false,
      accountNotFound: false,
      refetch: vi.fn(),
    });

    render(<WalletPage />);
    expect(screen.queryByRole("dialog", { name: "Receive payment" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /receive \/ show qr/i }));

    expect(
      screen.getByRole("dialog", { name: "Receive payment" })
    ).toBeInTheDocument();
  });
});

describe("WalletPage — SEP-0024 quick actions (#1459)", () => {
  const sampleBalances = [
    { asset_type: "native", balance: "120.0000000" },
    {
      asset_type: "credit_alphanum4",
      asset_code: "USDC",
      asset_issuer: "GUSDC",
      balance: "50.0000000",
    },
    {
      asset_type: "credit_alphanum4",
      asset_code: "EURC",
      asset_issuer: "GEURC",
      balance: "25.0000000",
    },
  ];

  const refetchMock = vi.fn();
  const addNotificationMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (useWallet as ReturnType<typeof vi.fn>).mockReturnValue({
      status: "connected",
      address: "GABC1234",
      network: "testnet",
      networkPassphrase: "Test SDF Network ; September 2015",
      error: null,
      toast: null,
    });
    (useBalanceHistory as ReturnType<typeof vi.fn>).mockReturnValue({
      balances: sampleBalances,
      series: [],
      status: "idle",
      isUnfunded: false,
      accountNotFound: false,
      refetch: refetchMock,
    });
    (useNotifications as ReturnType<typeof vi.fn>).mockReturnValue({
      add: addNotificationMock,
    });
    (useDemoModeGuard as ReturnType<typeof vi.fn>).mockReturnValue({
      isDemoMode: false,
      guard: (fn: (...a: unknown[]) => unknown) => fn,
    });
    (useOnlineStatus as ReturnType<typeof vi.fn>).mockReturnValue({
      connectionStatus: "online",
      cachedOrdersCount: 0,
      lastSyncedAt: null,
      disabledProps: {},
    });
  });

  it("opens Sep24InteractiveModal when clicking Deposit on a USDC row", async () => {
    vi.mocked(initiateSep24Transfer).mockResolvedValueOnce({
      anchorDomain: "anchor.usd.example.com",
      assetCode: "USDC",
      action: "deposit",
      interactiveUrl:
        "https://anchor.usd.example.com/sep24/interactive?id=tx-usdc-1",
      transactionId: "tx-usdc-1",
    });

    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Deposit USDC" }));

    await waitFor(() => {
      expect(initiateSep24Transfer).toHaveBeenCalledWith({
        assetCode: "USDC",
        action: "deposit",
        account: "GABC1234",
      });
    });

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Deposit USDC")).toBeInTheDocument();
    expect(screen.getByTitle("SEP-0024 deposit flow")).toHaveAttribute(
      "src",
      "https://anchor.usd.example.com/sep24/interactive?id=tx-usdc-1"
    );
  });

  it("opens Sep24InteractiveModal when clicking Withdraw on an EURC row and refreshes balance on completion", async () => {
    vi.mocked(initiateSep24Transfer).mockResolvedValueOnce({
      anchorDomain: "anchor.eur.example.com",
      assetCode: "EURC",
      action: "withdraw",
      interactiveUrl:
        "https://anchor.eur.example.com/sep24/interactive?id=tx-eurc-2",
      transactionId: "tx-eurc-2",
    });
    vi.mocked(verifySep24Transaction).mockResolvedValueOnce({
      id: "tx-eurc-2",
      status: "completed",
    });

    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Withdraw EURC" }));

    expect(await screen.findByText("Withdrawal EURC")).toBeInTheDocument();
    expect(initiateSep24Transfer).toHaveBeenCalledWith({
      assetCode: "EURC",
      action: "withdraw",
      account: "GABC1234",
    });

    fireEvent(
      window,
      new MessageEvent("message", {
        origin: "https://anchor.eur.example.com",
        data: { type: "transaction_complete" },
      })
    );

    await waitFor(() => {
      expect(refetchMock).toHaveBeenCalled();
      expect(addNotificationMock).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "success",
          title: "Withdrawal completed",
        })
      );
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("displays an error alert when anchor transfer initiation fails", async () => {
    vi.mocked(initiateSep24Transfer).mockRejectedValueOnce(
      new Error("Anchor transfer initiation failed (503): Service Unavailable")
    );

    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Deposit USDC" }));

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Anchor transfer initiation failed (503)");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("disables row actions in demo mode and while offline", () => {
    (useDemoModeGuard as ReturnType<typeof vi.fn>).mockReturnValue({
      isDemoMode: true,
      guard: (fn: (...a: unknown[]) => unknown) => fn,
    });

    const { rerender } = renderPage();
    expect(screen.getByRole("button", { name: "Deposit USDC" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Withdraw EURC" })
    ).toBeDisabled();

    (useDemoModeGuard as ReturnType<typeof vi.fn>).mockReturnValue({
      isDemoMode: false,
      guard: (fn: (...a: unknown[]) => unknown) => fn,
    });
    (useOnlineStatus as ReturnType<typeof vi.fn>).mockReturnValue({
      connectionStatus: "offline",
      cachedOrdersCount: 0,
      lastSyncedAt: null,
      disabledProps: {},
    });

    rerender(
      <NextIntlClientProvider locale="en" messages={messages}>
        <WalletPage />
      </NextIntlClientProvider>
    );

    expect(screen.getByRole("button", { name: "Deposit USDC" })).toBeDisabled();
    expect(initiateSep24Transfer).not.toHaveBeenCalled();
  });
});
