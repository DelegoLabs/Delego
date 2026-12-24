/**
 * Wallet page — edge-case render tests (#899)
 *
 * Verifies the page does not throw when the wallet is disconnected,
 * during a session switch (address becomes null), or while balances
 * are loading from Horizon.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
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

// Stable objects are required: TokenAllowancesCard's fetch callback depends
// on `network`, so a fresh literal per render would re-run its effect forever.
const networks = vi.hoisted(() => ({
  testnet: {
    id: "testnet",
    horizonUrl: "https://horizon-testnet.stellar.org",
    isLive: false,
  },
  mainnet: {
    id: "mainnet",
    horizonUrl: "https://horizon.stellar.org",
    isLive: true,
  },
  active: "testnet" as "testnet" | "mainnet",
}));

vi.mock("../../hooks/useNetwork", () => ({
  useNetwork: vi.fn(() => ({ network: networks[networks.active] })),
}));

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
  FriendbotModal: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? (
      <div role="dialog" aria-label="Fund testnet account">
        Friendbot
      </div>
    ) : null,
}));
vi.mock("../../components/wallet/BalanceSparkline", () => ({
  BalanceSparkline: () => null,
}));
vi.mock("../../components/wallet/AssetBreakdownTable", () => ({
  AssetBreakdownTable: () => null,
}));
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
    networks.active = "testnet";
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

describe("WalletPage — zero-balance Friendbot prompt", () => {
  const connected = {
    status: "connected",
    address: "GABC1234",
    network: "testnet",
    networkPassphrase: "Test SDF Network ; September 2015",
    error: null,
    toast: null,
  };

  function balances(overrides: Record<string, unknown> = {}) {
    return {
      balances: [],
      series: [],
      status: "idle",
      isUnfunded: false,
      accountNotFound: false,
      refetch: vi.fn(),
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    networks.active = "testnet";
    (useWallet as ReturnType<typeof vi.fn>).mockReturnValue(connected);
  });

  it("shows the prompt for a testnet account Horizon has never seen", () => {
    (useBalanceHistory as ReturnType<typeof vi.fn>).mockReturnValue(
      balances({ accountNotFound: true })
    );

    renderPage();
    expect(screen.getByText("Fund your testnet account")).toBeInTheDocument();
  });

  it("puts the prompt above the connection card, not inside the balance card", () => {
    (useBalanceHistory as ReturnType<typeof vi.fn>).mockReturnValue(
      balances({ isUnfunded: true })
    );

    renderPage();
    const prompt = screen
      .getByText("Fund your testnet account")
      .closest(".wallet-zero-state") as HTMLElement;
    const connectionBadge = screen.getByText("Connected");

    expect(
      prompt.compareDocumentPosition(connectionBadge) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(prompt.closest(".wallet-balance-card")).toBeNull();
  });

  it("opens FriendbotModal from the prompt", () => {
    (useBalanceHistory as ReturnType<typeof vi.fn>).mockReturnValue(
      balances({ isUnfunded: true })
    );

    renderPage();
    expect(
      screen.queryByRole("dialog", { name: "Fund testnet account" })
    ).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Fund your account" }));

    expect(
      screen.getByRole("dialog", { name: "Fund testnet account" })
    ).toBeInTheDocument();
  });

  it("does not show the prompt on mainnet, even with a zero balance", () => {
    networks.active = "mainnet";
    (useBalanceHistory as ReturnType<typeof vi.fn>).mockReturnValue(
      balances({ isUnfunded: true })
    );

    renderPage();
    expect(screen.queryByText("Fund your testnet account")).toBeNull();
  });

  it("does not show the prompt once the account holds XLM", () => {
    (useBalanceHistory as ReturnType<typeof vi.fn>).mockReturnValue(
      balances({
        balances: [{ asset_type: "native", balance: "100.0000000" }],
      })
    );

    renderPage();
    expect(screen.queryByText("Fund your testnet account")).toBeNull();
  });

  it("does not show the prompt when the balance could not be loaded", () => {
    (useBalanceHistory as ReturnType<typeof vi.fn>).mockReturnValue(
      balances({ status: "error" })
    );

    renderPage();
    expect(screen.queryByText("Fund your testnet account")).toBeNull();
  });
});
