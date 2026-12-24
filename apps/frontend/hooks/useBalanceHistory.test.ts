import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useBalanceHistory } from "./useBalanceHistory";

describe("useBalanceHistory", () => {
  const mockAddress = "GABC123456789EXAMPLE";
  const mockHorizonUrl = "https://horizon-testnet.stellar.org";

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns default state when address is null or disabled", () => {
    const { result } = renderHook(() =>
      useBalanceHistory(null, mockHorizonUrl, false)
    );

    expect(result.current.balances).toEqual([]);
    expect(result.current.series).toEqual([]);
    expect(result.current.status).toBe("idle");
    expect(result.current.isUnfunded).toBe(false);
  });

  it("handles 404 account not found gracefully as unfunded account", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      status: 404,
      ok: false,
      json: async () => ({}),
    } as Response);

    const { result } = renderHook(() =>
      useBalanceHistory(mockAddress, mockHorizonUrl, true)
    );

    await waitFor(() => {
      expect(result.current.accountNotFound).toBe(true);
    });

    expect(result.current.balances).toEqual([]);
    expect(result.current.series).toEqual([]);
    expect(result.current.status).toBe("idle");
  });

  it("fetches balances and builds series when account exists", async () => {
    const mockAccountResponse = {
      balances: [
        { asset_type: "native", balance: "150.0000000" },
        {
          asset_type: "credit_alphanum4",
          asset_code: "USDC",
          asset_issuer: "GDCBA",
          balance: "25.0000000",
        },
      ],
    };

    const mockEffectsResponse = {
      _embedded: {
        records: [
          {
            type: "account_credited",
            asset_type: "native",
            amount: "50.0000000",
            created_at: new Date().toISOString(),
          },
        ],
      },
      _links: {},
    };

    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => mockAccountResponse,
      } as Response)
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => mockEffectsResponse,
      } as Response);

    const { result } = renderHook(() =>
      useBalanceHistory(mockAddress, mockHorizonUrl, true)
    );

    await waitFor(() => {
      expect(result.current.status).toBe("idle");
      expect(result.current.balances.length).toBe(2);
    });

    expect(result.current.balances[0].balance).toBe("150.0000000");
    expect(result.current.series.length).toBe(30);
  });

  it("keeps the current balances visible while refetching", async () => {
    const account = (balance: string) =>
      ({
        status: 200,
        ok: true,
        json: async () => ({ balances: [{ asset_type: "native", balance }] }),
      }) as Response;
    const noEffects = {
      status: 200,
      ok: true,
      json: async () => ({ _embedded: { records: [] }, _links: {} }),
    } as Response;
    let resolveRefetch: (response: Response) => void = () => {};
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(account("10"))
      .mockResolvedValueOnce(noEffects)
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          resolveRefetch = resolve;
        })
      )
      .mockResolvedValueOnce(noEffects);

    const { result } = renderHook(() =>
      useBalanceHistory(mockAddress, mockHorizonUrl, true)
    );
    await waitFor(() => expect(result.current.balances).toHaveLength(1));

    let refetching: Promise<void> = Promise.resolve();
    act(() => {
      refetching = result.current.refetch();
    });
    expect(result.current.status).toBe("loading");
    expect(result.current.balances[0]?.balance).toBe("10");

    await act(async () => {
      resolveRefetch(account("25"));
      await refetching;
    });
    expect(result.current.status).toBe("idle");
    expect(result.current.balances[0]?.balance).toBe("25");
  });

  it("keeps the current balances when a refetch fails", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({
          balances: [{ asset_type: "native", balance: "10" }],
        }),
      } as Response)
      .mockResolvedValueOnce({ status: 500, ok: false } as Response)
      .mockResolvedValueOnce({ status: 500, ok: false } as Response);

    const { result } = renderHook(() =>
      useBalanceHistory(mockAddress, mockHorizonUrl, true)
    );
    await waitFor(() => expect(result.current.balances).toHaveLength(1));

    await act(() => result.current.refetch());

    expect(result.current.status).toBe("error");
    expect(result.current.balances[0]?.balance).toBe("10");
  });

  it("ignores late results for a previous account, and an old refetch loads the current one", async () => {
    const respond = (balance: string) =>
      ({
        status: 200,
        ok: true,
        json: async () => ({
          balances: [{ asset_type: "native", balance }],
          _embedded: { records: [] },
          _links: {},
        }),
      }) as Response;
    let resolveFirst: (response: Response) => void = () => {};
    const first = new Promise<Response>((resolve) => {
      resolveFirst = resolve;
    });
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation((input) =>
        String(input).endsWith("/accounts/GOLD")
          ? first
          : Promise.resolve(respond("2"))
      );

    const { result, rerender } = renderHook(
      ({ address }) => useBalanceHistory(address, mockHorizonUrl, true),
      { initialProps: { address: "GOLD" } }
    );
    const oldRefetch = result.current.refetch;
    rerender({ address: "GNEW" });
    await waitFor(() => expect(result.current.balances[0]?.balance).toBe("2"));

    await act(async () => resolveFirst(respond("1")));
    expect(result.current.balances[0]?.balance).toBe("2");

    fetchMock.mockClear();
    await act(() => oldRefetch());
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/accounts/GNEW");
  });
});
