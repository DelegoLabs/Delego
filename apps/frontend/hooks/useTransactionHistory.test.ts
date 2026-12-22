import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import {
  classifyOperation,
  isContractOperation,
  isPaymentOperation,
  mapHorizonOperation,
  useTransactionHistory,
  type TransactionFilter,
} from "./useTransactionHistory";

const ADDRESS = `G${"A".repeat(55)}`;
const OTHER = `G${"B".repeat(55)}`;
const HORIZON = "https://horizon-testnet.stellar.org";

function page(records: unknown[], next?: string, prev?: string) {
  return {
    _embedded: { records },
    _links: {
      next: next ? { href: next } : undefined,
      prev: prev ? { href: prev } : undefined,
    },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  } as Response;
}

describe("operation classification", () => {
  it("classifies payments and contract calls", () => {
    expect(classifyOperation({ type: "payment" })).toBe("payment");
    expect(classifyOperation({ type: "invoke_host_function" })).toBe(
      "contract"
    );
    expect(
      classifyOperation({
        type: "invoke_host_function",
        function: "invoke_escrow",
      })
    ).toBe("escrow");
    expect(
      classifyOperation({
        type: "invoke_host_function",
        parameters: { fn: "approve_allowance" },
      })
    ).toBe("allowance");
    expect(classifyOperation({ type: "set_options" })).toBe("other");
  });

  it("maps filters to the expected categories", () => {
    expect(isPaymentOperation("payment")).toBe(true);
    expect(isContractOperation("contract")).toBe(true);
    expect(isContractOperation("escrow")).toBe(true);
    expect(isContractOperation("allowance")).toBe(true);
    expect(isContractOperation("payment")).toBe(false);
  });

  it("maps a received payment with asset details", () => {
    const tx = mapHorizonOperation(
      {
        id: "1",
        type: "payment",
        from: OTHER,
        to: ADDRESS,
        amount: "10.5",
        asset_type: "credit_alphanum4",
        asset_code: "USDC",
        transaction_hash: "abc",
        transaction_successful: true,
        created_at: "2025-01-01T00:00:00Z",
      },
      ADDRESS
    );

    expect(tx).toMatchObject({
      id: "1",
      category: "payment",
      direction: "received",
      amount: "10.5",
      assetCode: "USDC",
      counterparty: OTHER,
      transactionHash: "abc",
      successful: true,
    });
  });

  it("maps native and account-creation amounts", () => {
    expect(
      mapHorizonOperation(
        {
          type: "create_account",
          funder: ADDRESS,
          account: OTHER,
          starting_balance: "2",
          transaction_hash: "def",
        },
        ADDRESS
      )
    ).toMatchObject({
      direction: "sent",
      amount: "2",
      assetCode: "XLM",
      counterparty: OTHER,
    });
  });
});

describe("useTransactionHistory", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("stays idle when disabled", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { result } = renderHook(() =>
      useTransactionHistory(null, HORIZON, false)
    );
    expect(result.current.status).toBe("idle");
    expect(result.current.transactions).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("loads and maps operations from Horizon", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse(
        page([
          {
            id: "1",
            type: "payment",
            from: OTHER,
            to: ADDRESS,
            amount: "5",
            asset_type: "native",
            transaction_hash: "tx1",
            transaction_successful: true,
            created_at: "2025-01-01T00:00:00Z",
          },
          {
            id: "2",
            type: "invoke_host_function",
            function: "invoke_escrow",
            transaction_hash: "tx2",
            created_at: "2025-01-02T00:00:00Z",
          },
        ])
      )
    );

    const { result } = renderHook(() =>
      useTransactionHistory(ADDRESS, HORIZON, true, "all")
    );

    await waitFor(() => expect(result.current.status).toBe("idle"));
    expect(result.current.transactions).toHaveLength(2);
    expect(result.current.transactions[0].assetCode).toBe("XLM");
    expect(result.current.transactions[1].category).toBe("escrow");
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining(`/accounts/${ADDRESS}/operations?order=desc`)
    );
  });

  it("filters to payments or contract calls", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse(
        page([
          { id: "1", type: "payment", transaction_hash: "a" },
          { id: "2", type: "invoke_host_function", transaction_hash: "b" },
          { id: "3", type: "set_options", transaction_hash: "c" },
        ])
      )
    );

    const { result, rerender } = renderHook(
      ({ filter }: { filter: TransactionFilter }) =>
        useTransactionHistory(ADDRESS, HORIZON, true, filter),
      { initialProps: { filter: "payments" } }
    );

    await waitFor(() => expect(result.current.transactions).toHaveLength(1));
    expect(result.current.transactions[0].id).toBe("1");

    rerender({ filter: "contract" });
    expect(result.current.transactions).toHaveLength(1);
    expect(result.current.transactions[0].id).toBe("2");
  });

  it("treats a 404 as an empty account", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({}, 404));

    const { result } = renderHook(() =>
      useTransactionHistory(ADDRESS, HORIZON, true)
    );

    await waitFor(() => expect(result.current.status).toBe("idle"));
    expect(result.current.transactions).toEqual([]);
    expect(result.current.error).toBeNull();
  });

  it("surfaces Horizon failures", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({}, 500));

    const { result } = renderHook(() =>
      useTransactionHistory(ADDRESS, HORIZON, true)
    );

    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.error).toMatch(/failed/i);
  });

  it("paginates forward and backward using Horizon links", async () => {
    const nextUrl = `${HORIZON}/accounts/${ADDRESS}/operations?order=desc&limit=20&cursor=next`;
    const prevUrl = `${HORIZON}/accounts/${ADDRESS}/operations?order=desc&limit=20&cursor=prev`;
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    fetchSpy.mockResolvedValueOnce(
      jsonResponse(page([{ id: "1", type: "payment" }], nextUrl))
    );
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(page([{ id: "2", type: "payment" }], nextUrl, prevUrl))
    );
    fetchSpy.mockResolvedValueOnce(
      jsonResponse(page([{ id: "1", type: "payment" }], nextUrl))
    );

    const { result } = renderHook(() =>
      useTransactionHistory(ADDRESS, HORIZON, true)
    );

    await waitFor(() => expect(result.current.transactions[0]?.id).toBe("1"));
    expect(result.current.hasNext).toBe(true);
    expect(result.current.hasPrevious).toBe(false);

    act(() => result.current.nextPage());

    await waitFor(() => expect(result.current.transactions[0]?.id).toBe("2"));
    expect(result.current.pageIndex).toBe(1);
    expect(result.current.hasPrevious).toBe(true);
    expect(fetchSpy).toHaveBeenLastCalledWith(nextUrl);

    act(() => result.current.previousPage());

    await waitFor(() => expect(result.current.transactions[0]?.id).toBe("1"));
    expect(result.current.pageIndex).toBe(0);
    expect(fetchSpy).toHaveBeenLastCalledWith(prevUrl);
  });
});
