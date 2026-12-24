// @vitest-environment jsdom
import { describe, it, expect, expectTypeOf, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../messages/en.json";
import deMessages from "../../messages/de.json";
import LoginPage from "./page";
import { isDemoMode, DEMO_WALLET_ADDRESS } from "../../lib/demoMode";
import { AUTH_TOKEN_COOKIE } from "../../lib/authSession";
import type { WalletOption } from "../../hooks/useWalletAdapters";
import type { LedgerConnectionState } from "@delegolabs/types";

const {
  mockReplace,
  searchState,
  mockSetToken,
  mockWalletConnect,
  mockUseWallet,
  mockUseWalletAdapters,
  mockGetWalletAdapter,
  mockSaveSelectedWalletId,
  mockLoadSelectedWalletId,
  mockConnectLedger,
} = vi.hoisted(() => ({
  mockReplace: vi.fn(),
  searchState: { value: "" },
  mockSetToken: vi.fn(),
  mockWalletConnect: vi.fn(),
  mockUseWallet: vi.fn(),
  mockUseWalletAdapters: vi.fn(),
  mockGetWalletAdapter: vi.fn(),
  mockSaveSelectedWalletId: vi.fn(),
  mockLoadSelectedWalletId: vi.fn(() => null as string | null),
  mockConnectLedger: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(searchState.value),
}));

vi.mock("../../lib/api", () => ({
  api: { setToken: mockSetToken },
}));

vi.mock("../../hooks/useWallet", () => ({
  useWallet: mockUseWallet,
}));

vi.mock("../../hooks/useWalletAdapters", () => ({
  useWalletAdapters: mockUseWalletAdapters,
}));

vi.mock("../../lib/wallet/ledgerAdapter", () => ({
  DEFAULT_LEDGER_BIP32_PATH: "44'/148'/0'",
  ledgerAdapter: {
    connectLedger: mockConnectLedger,
  },
}));

vi.mock("../../lib/wallet", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/wallet")>();
  return {
    ...actual,
    getWalletAdapter: mockGetWalletAdapter,
    loadSelectedWalletId: mockLoadSelectedWalletId,
    saveSelectedWalletId: mockSaveSelectedWalletId,
  };
});

const WALLETS: WalletOption[] = [
  {
    id: "freighter",
    name: "Freighter",
    installUrl: "https://www.freighter.app/",
    installed: true,
  },
  {
    id: "lobstr",
    name: "LOBSTR",
    installUrl: "https://lobstr.co/signer-extension",
    installed: true,
  },
  {
    id: "ledger",
    name: "Ledger Hardware Wallet",
    installUrl: "https://www.ledger.com/",
    installed: true,
  },
];

function renderLogin(locale: "en" | "de" = "en") {
  const messages = locale === "de" ? deMessages : enMessages;
  return render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      <LoginPage />
    </NextIntlClientProvider>
  );
}

describe("LedgerConnectionState", () => {
  it("is exported from @delegolabs/types with the login flow contract", () => {
    expectTypeOf<LedgerConnectionState>().toMatchTypeOf<{
      isConnected: boolean;
      bip32Path: string;
      publicKey?: string;
      deviceModel?: string;
      isAppOpen: boolean;
    }>();
  });
});

describe("LoginPage", () => {
  const mockLobstrConnect = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    document.cookie = `${AUTH_TOKEN_COOKIE}=; path=/; max-age=0`;
    searchState.value = "";

    mockUseWallet.mockReturnValue({
      status: "disconnected",
      address: null,
      network: null,
      networkPassphrase: null,
      error: null,
      connect: mockWalletConnect,
      disconnect: vi.fn(),
      refresh: vi.fn(),
    });

    mockUseWalletAdapters.mockReturnValue({
      wallets: WALLETS,
      checking: false,
    });

    mockGetWalletAdapter.mockImplementation((id?: string | null) => {
      if (id === "lobstr") {
        return {
          id: "lobstr",
          name: "LOBSTR",
          installUrl: "https://lobstr.co/signer-extension",
          connect: mockLobstrConnect,
        };
      }
      if (id === "ledger") {
        return {
          id: "ledger",
          name: "Ledger Hardware Wallet",
          installUrl: "https://www.ledger.com/",
          connect: vi.fn(),
        };
      }
      return {
        id: "freighter",
        name: "Freighter",
        installUrl: "https://www.freighter.app/",
        connect: vi.fn(),
      };
    });
  });

  it("renders all three wallet adapters with localized English copy", () => {
    renderLogin("en");

    expect(
      screen.getByRole("heading", { level: 1, name: "Sign in to Delego" })
    ).toBeInTheDocument();
    expect(screen.getByText("Freighter")).toBeInTheDocument();
    expect(screen.getByText("LOBSTR")).toBeInTheDocument();
    expect(screen.getByText("Ledger Hardware Wallet")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Connect with Freighter" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Connect with LOBSTR" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Connect with Ledger Hardware Wallet" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try Demo Mode" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Choose a demo scenario" })
    ).toHaveAttribute("href", "/demo");
  });

  it("renders fully localized German copy via next-intl", () => {
    renderLogin("de");

    expect(
      screen.getByRole("heading", { level: 1, name: "Bei Delego anmelden" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Wallet auswählen" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Mit Freighter verbinden" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Mit LOBSTR verbinden" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Demo-Modus testen" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Demo-Szenario auswählen" })
    ).toBeInTheDocument();
  });

  it("connects Freighter via useWallet and saves selection", async () => {
    mockWalletConnect.mockResolvedValueOnce(undefined);
    renderLogin();

    fireEvent.click(
      screen.getByRole("button", { name: "Connect with Freighter" })
    );

    await waitFor(() => {
      expect(mockSaveSelectedWalletId).toHaveBeenCalledWith("freighter");
      expect(mockWalletConnect).toHaveBeenCalledWith("freighter");
    });
  });

  it("completes session and redirects to sanitized returnTo when Freighter connects", async () => {
    searchState.value = "?returnTo=%2Fdelegations";
    mockUseWallet.mockReturnValue({
      status: "connected",
      address: "GFREIGHTER123456",
      network: "TESTNET",
      networkPassphrase: "Test SDF Network ; September 2015",
      error: null,
      connect: mockWalletConnect,
      disconnect: vi.fn(),
      refresh: vi.fn(),
    });

    renderLogin();

    await waitFor(() => {
      expect(document.cookie).toContain(`${AUTH_TOKEN_COOKIE}=wallet-session`);
      expect(mockSetToken).toHaveBeenCalledWith("GFREIGHTER123456");
      expect(mockReplace).toHaveBeenCalledWith("/delegations");
    });
  });

  it("connects LOBSTR through its wallet adapter and redirects", async () => {
    searchState.value = "?next=%2Forders";
    mockLobstrConnect.mockResolvedValueOnce("GLOBSTR123456");
    renderLogin();

    fireEvent.click(
      screen.getByRole("button", { name: "Connect with LOBSTR" })
    );

    await waitFor(() => {
      expect(mockLobstrConnect).toHaveBeenCalledTimes(1);
      expect(document.cookie).toContain(`${AUTH_TOKEN_COOKIE}=wallet-session`);
      expect(mockSetToken).toHaveBeenCalledWith("GLOBSTR123456");
      expect(mockReplace).toHaveBeenCalledWith("/orders");
    });
  });

  it("opens the Ledger connection wizard and completes session on connect", async () => {
    mockConnectLedger.mockResolvedValueOnce({
      isConnected: true,
      bip32Path: "44'/148'/0'",
      publicKey: "GLEDGER123456",
      deviceModel: "nanoX",
      isAppOpen: true,
    });
    renderLogin();

    fireEvent.click(
      screen.getByRole("button", { name: "Connect with Ledger Hardware Wallet" })
    );

    expect(
      screen.getByRole("dialog", { name: "Connect Ledger Hardware Wallet" })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Connect Ledger" }));

    await waitFor(() => {
      expect(mockConnectLedger).toHaveBeenCalledWith("44'/148'/0'");
      expect(mockSetToken).toHaveBeenCalledWith("GLEDGER123456");
      expect(mockReplace).toHaveBeenCalledWith("/dashboard");
    });
  });

  it("surfaces adapter errors with a Try again action", async () => {
    mockLobstrConnect
      .mockRejectedValueOnce(new Error("LOBSTR access was denied"))
      .mockResolvedValueOnce("GLOBSTRRETRY");
    renderLogin();

    fireEvent.click(
      screen.getByRole("button", { name: "Connect with LOBSTR" })
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("LOBSTR access was denied");

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => {
      expect(mockLobstrConnect).toHaveBeenCalledTimes(2);
      expect(mockSetToken).toHaveBeenCalledWith("GLOBSTRRETRY");
      expect(mockReplace).toHaveBeenCalledWith("/dashboard");
    });
  });

  it("enables demo mode, sets session cookie, and redirects on Try Demo Mode", () => {
    searchState.value = "?returnTo=%2Fdelegations";
    renderLogin();

    fireEvent.click(screen.getByRole("button", { name: "Try Demo Mode" }));

    expect(isDemoMode()).toBe(true);
    expect(document.cookie).toContain(`${AUTH_TOKEN_COOKIE}=demo-session`);
    expect(mockSetToken).toHaveBeenCalledWith(DEMO_WALLET_ADDRESS);
    expect(mockReplace).toHaveBeenCalledWith("/delegations");
  });

  it("sanitizes unsafe external redirect targets", () => {
    searchState.value = "?returnTo=https://evil.example/phish";
    renderLogin();

    fireEvent.click(screen.getByRole("button", { name: "Try Demo Mode" }));

    expect(mockReplace).toHaveBeenCalledWith("/dashboard");
  });
});
