import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TimeoutRefundButton } from "./TimeoutRefundButton";
import { WALLET_CANCELLED_MESSAGE } from "../../services/wallet";
import { resetTransactionLock } from "../../hooks/useTransactionLock";

const { invokeEscrowRefundMock } = vi.hoisted(() => ({
  invokeEscrowRefundMock: vi.fn(),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

vi.mock("../../hooks/useNetwork", () => ({
  useNetwork: () => ({
    network: {
      sorobanRpcUrl: "https://rpc.example.com",
      networkPassphrase: "Test SDF Network ; September 2015",
    },
  }),
}));

vi.mock("../../hooks/useWallet", () => ({
  useWallet: () => ({ address: "GABCDEFGHIJKLMNOPQRSTUVWXYZ234567" }),
}));

vi.mock("../../hooks/useCurrency", () => ({
  useCurrency: () => ({ currencyId: "XLM", rate: null }),
}));

vi.mock("../../lib/timeoutRefund", () => ({
  LEDGER_CLOSE_SECONDS: 5,
  computeTimeoutRefundState: (
    currentLedger: number,
    timeoutLedger: number,
    refundAmountStroops: string
  ) => ({
    canRefund: true,
    currentLedger,
    timeoutLedger,
    refundAmountStroops,
    remainingLedgers: 0,
  }),
  fetchCurrentLedger: vi.fn().mockResolvedValue(100),
  formatLedgerCountdown: () => "ready",
  invokeEscrowRefund: invokeEscrowRefundMock,
  signWithFreighter: vi.fn(),
}));

function renderButton(confirmMessage?: string) {
  return render(
    <TimeoutRefundButton
      contractId="CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
      timeoutLedger={100}
      refundAmountStroops="10000000"
      initialLedger={100}
      confirmMessage={confirmMessage}
    />
  );
}

describe("TimeoutRefundButton confirmation", () => {
  beforeEach(() => {
    invokeEscrowRefundMock.mockReset();
    vi.spyOn(window, "confirm").mockReturnValue(false);
  });

  it("does not submit a timeout refund when the user cancels confirmation", async () => {
    const user = userEvent.setup();
    renderButton("Claim this refund?");

    await user.click(screen.getByRole("button", { name: /claim full refund/i }));

    expect(window.confirm).toHaveBeenCalledWith("Claim this refund?");
    expect(invokeEscrowRefundMock).not.toHaveBeenCalled();
  });
});

describe("TimeoutRefundButton wallet rejection handling (#743)", () => {
  beforeEach(() => {
    invokeEscrowRefundMock.mockReset();
  });

  it("shows a neutral notice (not an error) when the user cancels in their wallet", async () => {
    const user = userEvent.setup();
    invokeEscrowRefundMock.mockRejectedValue(
      new Error("User declined to sign the transaction")
    );

    renderButton();
    await user.click(screen.getByRole("button", { name: /claim full refund/i }));

    expect(
      await screen.findByText(WALLET_CANCELLED_MESSAGE)
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("still surfaces a real signing failure as an error", async () => {
    const user = userEvent.setup();
    invokeEscrowRefundMock.mockRejectedValue(
      new Error("The refund transaction failed on-chain.")
    );

    renderButton();
    await user.click(screen.getByRole("button", { name: /claim full refund/i }));

    expect(
      await screen.findByText("The refund transaction failed on-chain.")
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});

describe("TimeoutRefundButton double-submit lock (#937)", () => {
  beforeEach(() => {
    invokeEscrowRefundMock.mockReset();
    resetTransactionLock();
  });

  it("submits once for rapid multi-clicks and disables while signing", async () => {
    const user = userEvent.setup();
    let settle!: (value: { txHash: string }) => void;
    invokeEscrowRefundMock.mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      })
    );

    renderButton();
    const button = screen.getByRole("button", { name: /claim full refund/i });
    await user.tripleClick(button);

    expect(invokeEscrowRefundMock).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();

    settle({ txHash: "abcdef1234567890" });
    expect(await screen.findByText(/refund claimed/i)).toBeInTheDocument();
  });

  it("re-enables the button after the user declines the signature", async () => {
    const user = userEvent.setup();
    invokeEscrowRefundMock.mockRejectedValue(
      new Error("User declined to sign the transaction")
    );

    renderButton();
    const button = screen.getByRole("button", { name: /claim full refund/i });
    await user.click(button);

    expect(await screen.findByText(WALLET_CANCELLED_MESSAGE)).toBeInTheDocument();
    expect(button).toBeEnabled();
  });
});
