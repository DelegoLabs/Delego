import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { LedgerConnectionWizard } from "./LedgerConnectionWizard";
import { ledgerAdapter } from "@/lib/wallet/ledgerAdapter";

vi.mock("@/lib/wallet/ledgerAdapter", () => ({
  DEFAULT_LEDGER_BIP32_PATH: "44'/148'/0'",
  ledgerAdapter: {
    connectLedger: vi.fn(),
  },
}));

describe("LedgerConnectionWizard", () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    onConnected: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders wizard steps and handles connection button", async () => {
    vi.mocked(ledgerAdapter.connectLedger).mockResolvedValueOnce({
      isConnected: true,
      bip32Path: "44'/148'/0'",
      publicKey: "GABCLEDGER1234567890",
      deviceModel: "nanoX",
      isAppOpen: true,
    });

    render(<LedgerConnectionWizard {...defaultProps} />);

    expect(screen.getByText("Connect Ledger Hardware Wallet")).toBeInTheDocument();

    const connectBtn = screen.getByRole("button", { name: /Connect Ledger/i });
    fireEvent.click(connectBtn);

    await waitFor(() => {
      expect(ledgerAdapter.connectLedger).toHaveBeenCalledWith("44'/148'/0'");
      expect(screen.getByText("Ledger connected")).toBeInTheDocument();
      expect(screen.getByText("Device: nanoX")).toBeInTheDocument();
      expect(defaultProps.onConnected).toHaveBeenCalled();
    });
  });

  it("traps keyboard focus and closes on Escape", () => {
    render(<LedgerConnectionWizard {...defaultProps} />);

    const closeButton = screen.getByRole("button", { name: "Close Ledger wizard" });
    const pathInput = screen.getByRole("textbox");
    const cancelButton = screen.getByRole("button", { name: "Cancel" });
    const connectButton = screen.getByRole("button", { name: "Connect Ledger" });

    expect(closeButton).toHaveFocus();

    fireEvent.keyDown(document, { key: "Tab" });
    expect(pathInput).toHaveFocus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(cancelButton).toHaveFocus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(connectButton).toHaveFocus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(closeButton).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
  });

  it("uses calm success copy without exclamation marks", async () => {
    vi.mocked(ledgerAdapter.connectLedger).mockResolvedValueOnce({
      isConnected: true,
      bip32Path: "44'/148'/0'",
      publicKey: "GABCLEDGER1234567890",
      deviceModel: "nanoX",
      isAppOpen: true,
    });

    render(<LedgerConnectionWizard {...defaultProps} />);
    fireEvent.click(screen.getByRole("button", { name: /Connect Ledger/i }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Ledger connected");
    });
    expect(screen.getByRole("status").textContent).not.toContain("!");
  });
});
