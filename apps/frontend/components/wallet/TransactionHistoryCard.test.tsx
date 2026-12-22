import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  TransactionHistoryCard,
  stellarExpertTxUrl,
} from "./TransactionHistoryCard";
import { useTransactionHistory } from "../../hooks/useTransactionHistory";
import type { WalletTransaction } from "../../hooks/useTransactionHistory";

vi.mock("../../hooks/useTransactionHistory", () => ({
  useTransactionHistory: vi.fn(),
}));

const ADDRESS = `G${"A".repeat(55)}`;

function tx(overrides: Partial<WalletTransaction> = {}): WalletTransaction {
  return {
    id: "1",
    operationType: "payment",
    category: "payment",
    direction: "received",
    amount: "12.5",
    assetCode: "XLM",
    counterparty: `G${"B".repeat(55)}`,
    createdAt: "2025-01-01T00:00:00Z",
    transactionHash: "abc123",
    successful: true,
    ...overrides,
  };
}

function state(overrides: Record<string, unknown> = {}) {
  return {
    transactions: [tx()],
    status: "idle",
    error: null,
    pageIndex: 0,
    hasNext: false,
    hasPrevious: false,
    nextPage: vi.fn(),
    previousPage: vi.fn(),
    refresh: vi.fn(),
    ...overrides,
  };
}

describe("TransactionHistoryCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders nothing when the wallet is disconnected", () => {
    (useTransactionHistory as ReturnType<typeof vi.fn>).mockReturnValue(
      state()
    );
    const { container } = render(
      <TransactionHistoryCard
        address={null}
        horizonUrl="https://horizon-testnet.stellar.org"
        networkId="testnet"
        isConnected={false}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders transactions with a Stellar Expert deep link", () => {
    (useTransactionHistory as ReturnType<typeof vi.fn>).mockReturnValue(
      state()
    );
    render(
      <TransactionHistoryCard
        address={ADDRESS}
        horizonUrl="https://horizon-testnet.stellar.org"
        networkId="testnet"
        isConnected
      />
    );

    expect(screen.getByText(/Payment · 12\.5 XLM/)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /view transaction abc123/i });
    expect(link).toHaveAttribute(
      "href",
      stellarExpertTxUrl("abc123", "testnet")
    );
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("uses the public explorer for mainnet", () => {
    expect(stellarExpertTxUrl("deadbeef", "mainnet")).toBe(
      "https://stellar.expert/explorer/public/tx/deadbeef"
    );
  });

  it("switches filters", () => {
    const mock = useTransactionHistory as ReturnType<typeof vi.fn>;
    mock.mockReturnValue(state());
    render(
      <TransactionHistoryCard
        address={ADDRESS}
        horizonUrl="https://horizon-testnet.stellar.org"
        networkId="testnet"
        isConnected
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Payments" }));
    expect(mock).toHaveBeenLastCalledWith(
      ADDRESS,
      "https://horizon-testnet.stellar.org",
      true,
      "payments"
    );
  });

  it("shows empty, loading, and error states", () => {
    const mock = useTransactionHistory as ReturnType<typeof vi.fn>;

    mock.mockReturnValue(state({ transactions: [] }));
    const { rerender } = render(
      <TransactionHistoryCard
        address={ADDRESS}
        horizonUrl="https://horizon-testnet.stellar.org"
        networkId="testnet"
        isConnected
      />
    );
    expect(screen.getByText(/no transactions found/i)).toBeInTheDocument();

    mock.mockReturnValue(state({ transactions: [], status: "loading" }));
    rerender(
      <TransactionHistoryCard
        address={ADDRESS}
        horizonUrl="https://horizon-testnet.stellar.org"
        networkId="testnet"
        isConnected
      />
    );
    expect(screen.getByText(/loading transactions/i)).toBeInTheDocument();

    mock.mockReturnValue(
      state({ transactions: [], status: "error", error: "Horizon down" })
    );
    rerender(
      <TransactionHistoryCard
        address={ADDRESS}
        horizonUrl="https://horizon-testnet.stellar.org"
        networkId="testnet"
        isConnected
      />
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Horizon down");
  });

  it("wires pagination buttons", () => {
    const nextPage = vi.fn();
    const previousPage = vi.fn();
    (useTransactionHistory as ReturnType<typeof vi.fn>).mockReturnValue(
      state({
        hasNext: true,
        hasPrevious: true,
        pageIndex: 1,
        nextPage,
        previousPage,
      })
    );
    render(
      <TransactionHistoryCard
        address={ADDRESS}
        horizonUrl="https://horizon-testnet.stellar.org"
        networkId="testnet"
        isConnected
      />
    );

    expect(screen.getByText("Page 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(nextPage).toHaveBeenCalledTimes(1);
    expect(previousPage).toHaveBeenCalledTimes(1);
  });
});
