import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AssetBreakdownTable } from "./AssetBreakdownTable";
import type { HorizonBalance } from "../../hooks/useBalanceHistory";
import * as sep24Module from "../../lib/anchor/sep24";

vi.mock("../../hooks/useTomlCache", () => ({
  useTomlCache: () => ({
    getIssuerDomain: (issuer: string) =>
      issuer === "GUSDC" ? "centre.io" : "zzz.example",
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

const balances: HorizonBalance[] = [
  {
    asset_type: "credit_alphanum4",
    asset_code: "USDC",
    asset_issuer: "GUSDC",
    balance: "42.5",
  },
  { asset_type: "native", balance: "10" },
  {
    asset_type: "credit_alphanum4",
    asset_code: "EURC",
    asset_issuer: "GEURC",
    balance: "250",
  },
];

function renderTable(items: HorizonBalance[] = balances) {
  return render(
    <AssetBreakdownTable
      balances={items}
      horizonUrl="https://horizon-testnet.stellar.org"
      isLiveNetwork={false}
    />
  );
}

/** Asset codes in current row order. */
function assetCodes(): string[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.querySelector(".asset-code-badge")?.textContent ?? "");
}

function columnHeader(name: RegExp) {
  return screen.getByRole("columnheader", { name });
}

describe("AssetBreakdownTable sorting", () => {
  it("sorts by asset code ascending by default and exposes aria-sort", () => {
    renderTable();

    expect(assetCodes()).toEqual(["EURC", "USDC", "XLM"]);
    expect(columnHeader(/^asset$/i)).toHaveAttribute("aria-sort", "ascending");
    expect(columnHeader(/^balance$/i)).toHaveAttribute("aria-sort", "none");
    expect(columnHeader(/^issuer domain$/i)).toHaveAttribute(
      "aria-sort",
      "none"
    );
  });

  it("sorts balances numerically and toggles direction on repeat clicks", async () => {
    const user = userEvent.setup();
    renderTable();

    await user.click(screen.getByRole("button", { name: /^balance$/i }));

    expect(assetCodes()).toEqual(["XLM", "USDC", "EURC"]);
    expect(columnHeader(/^balance$/i)).toHaveAttribute(
      "aria-sort",
      "ascending"
    );
    expect(columnHeader(/^asset$/i)).toHaveAttribute("aria-sort", "none");

    await user.click(screen.getByRole("button", { name: /^balance$/i }));

    expect(assetCodes()).toEqual(["EURC", "USDC", "XLM"]);
    expect(columnHeader(/^balance$/i)).toHaveAttribute(
      "aria-sort",
      "descending"
    );
  });

  it("sorts by issuer domain and resets to ascending for a new column", async () => {
    const user = userEvent.setup();
    renderTable();

    await user.click(screen.getByRole("button", { name: /^issuer domain$/i }));

    expect(assetCodes()).toEqual(["USDC", "XLM", "EURC"]);
    expect(columnHeader(/^issuer domain$/i)).toHaveAttribute(
      "aria-sort",
      "ascending"
    );

    await user.click(screen.getByRole("button", { name: /^asset$/i }));

    expect(assetCodes()).toEqual(["EURC", "USDC", "XLM"]);
    expect(columnHeader(/^asset$/i)).toHaveAttribute("aria-sort", "ascending");
  });

  it("supports keyboard activation with Enter and Space", async () => {
    const user = userEvent.setup();
    renderTable();

    const balanceButton = screen.getByRole("button", { name: /^balance$/i });
    balanceButton.focus();
    expect(balanceButton).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(columnHeader(/^balance$/i)).toHaveAttribute(
      "aria-sort",
      "ascending"
    );

    await user.keyboard(" ");
    expect(columnHeader(/^balance$/i)).toHaveAttribute(
      "aria-sort",
      "descending"
    );
  });

  it("keeps equal values in their original order", async () => {
    const user = userEvent.setup();
    renderTable([
      {
        asset_type: "credit_alphanum4",
        asset_code: "USDC",
        asset_issuer: "GUSDC",
        balance: "10",
      },
      {
        asset_type: "credit_alphanum4",
        asset_code: "EURC",
        asset_issuer: "GEURC",
        balance: "10",
      },
    ]);

    await user.click(screen.getByRole("button", { name: /^balance$/i }));

    expect(assetCodes()).toEqual(["USDC", "EURC"]);
  });

  it("renders nothing when there are no balances", () => {
    const { container } = renderTable([]);

    expect(container).toBeEmptyDOMElement();
  });
});

describe("AssetBreakdownTable SEP-0024 actions", () => {
  it("shows Deposit/Withdraw actions only for supported anchor assets", () => {
    renderTable();

    expect(
      screen.getByRole("button", { name: "Deposit USDC" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Withdraw USDC" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Deposit EURC" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Withdraw EURC" })
    ).toBeInTheDocument();

    // The native XLM row is not an anchor asset and gets no actions.
    expect(screen.queryByRole("button", { name: "Deposit XLM" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Withdraw XLM" })).toBeNull();

    expect(
      screen.getAllByRole("button", { name: /^(Deposit|Withdraw) / })
    ).toHaveLength(4);
  });

  it("initiates a deposit and opens Sep24InteractiveModal when a row action is clicked", async () => {
    const user = userEvent.setup();
    vi.mocked(sep24Module.initiateSep24Transfer).mockResolvedValueOnce({
      anchorDomain: "anchor.usdc.example.com",
      assetCode: "USDC",
      action: "deposit",
      interactiveUrl:
        "https://anchor.usdc.example.com/sep24/interactive?id=tx1",
      transactionId: "tx1",
    });

    renderTable();

    await user.click(screen.getByRole("button", { name: "Deposit USDC" }));

    await waitFor(() => {
      expect(sep24Module.initiateSep24Transfer).toHaveBeenCalledWith({
        assetCode: "USDC",
        action: "deposit",
        account: "",
        authToken: undefined,
      });
    });

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Deposit USDC")).toBeInTheDocument();
  });

  it("surfaces an error when transfer initiation fails", async () => {
    const user = userEvent.setup();
    vi.mocked(sep24Module.initiateSep24Transfer).mockRejectedValueOnce(
      new Error("Anchor unavailable")
    );

    renderTable();

    await user.click(screen.getByRole("button", { name: "Withdraw EURC" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Anchor unavailable"
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps a newer transfer open when an earlier one completes late", async () => {
    const user = userEvent.setup();
    const sessionFor = (assetCode: string, transactionId: string) => ({
      anchorDomain: `anchor.${assetCode.toLowerCase()}.example.com`,
      assetCode,
      action: "deposit" as const,
      interactiveUrl: `https://anchor.${assetCode.toLowerCase()}.example.com/sep24/interactive?id=${transactionId}`,
      transactionId,
    });
    vi.mocked(sep24Module.initiateSep24Transfer)
      .mockResolvedValueOnce(sessionFor("USDC", "tx-a"))
      .mockResolvedValueOnce(sessionFor("EURC", "tx-b"));
    let completeFirst: (value: { status: "completed" }) => void = () => {};
    vi.mocked(sep24Module.verifySep24Transaction).mockReturnValueOnce(
      new Promise((resolve) => {
        completeFirst = resolve as typeof completeFirst;
      }) as ReturnType<typeof sep24Module.verifySep24Transaction>
    );

    renderTable();

    await user.click(screen.getByRole("button", { name: "Deposit USDC" }));
    await screen.findByRole("dialog", { name: "Deposit USDC" });
    fireEvent(
      window,
      new MessageEvent("message", {
        origin: "https://anchor.usdc.example.com",
        data: { type: "transaction_complete" },
      })
    );
    fireEvent(
      window,
      new MessageEvent("message", {
        origin: "https://anchor.usdc.example.com",
        data: { type: "close" },
      })
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await user.click(screen.getByRole("button", { name: "Deposit EURC" }));
    await screen.findByRole("dialog", { name: "Deposit EURC" });
    await act(async () => completeFirst({ status: "completed" }));

    expect(
      screen.getByRole("dialog", { name: "Deposit EURC" })
    ).toBeInTheDocument();
  });
});
