import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LEDGER_UNAVAILABLE_MESSAGE,
  LedgerAdapter,
  ledgerAdapter,
} from "./ledgerAdapter";

vi.mock("@ledgerhq/hw-transport-webhid", () => ({
  default: {
    create: vi.fn().mockResolvedValue({
      deviceModel: { id: "nanoS" },
      close: vi.fn(),
    }),
  },
}));

vi.mock("@ledgerhq/hw-app-str", () => ({
  default: vi.fn().mockImplementation(() => ({
    getPublicKey: vi
      .fn()
      .mockResolvedValue({ publicKey: "GABCLEDGER1234567890" }),
    signTransaction: vi
      .fn()
      .mockResolvedValue({ signature: Buffer.from("fakesig") }),
    signHash: vi
      .fn()
      .mockResolvedValue({ signature: Buffer.from("fakehashsig") }),
  })),
}));

describe("LedgerAdapter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("navigator", { hid: {} });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("detects WebHID availability", async () => {
    const available = await ledgerAdapter.detect();
    expect(available).toBe(true);
  });

  it("reports no support when the browser has no WebHID", async () => {
    vi.stubGlobal("navigator", {});
    expect(await ledgerAdapter.detect()).toBe(false);
    await expect(ledgerAdapter.connectLedger()).rejects.toThrow(
      "WebHID is not supported in this browser environment."
    );
  });

  it("connects and retrieves public key from mock device", async () => {
    const state = await ledgerAdapter.connectLedger("44'/148'/0'");
    expect(state.isConnected).toBe(true);
    expect(state.publicKey).toBe("GABCLEDGER1234567890");
    expect(state.deviceModel).toBe("nanoS");
  });

  it("signs transaction with mock app", async () => {
    const sig = await ledgerAdapter.signTransaction("BASE64XDR");
    expect(sig).toBe(Buffer.from("fakesig").toString("base64"));
  });

  it("signs blobs with mock app", async () => {
    const signature = await ledgerAdapter.signBlob(new Uint8Array([1, 2, 3]));
    expect(Array.from(signature)).toEqual(
      Array.from(Buffer.from("fakehashsig"))
    );
  });

  it("falls back cleanly when the Ledger packages cannot be loaded", async () => {
    vi.resetModules();
    vi.doMock("@ledgerhq/hw-transport-webhid", () => {
      throw new Error("Cannot find module '@ledgerhq/hw-transport-webhid'");
    });
    vi.doMock("@ledgerhq/hw-app-str", () => {
      throw new Error("Cannot find module '@ledgerhq/hw-app-str'");
    });

    const fresh = await import("./ledgerAdapter");
    const adapter = new fresh.LedgerAdapter();

    await expect(adapter.connectLedger()).rejects.toBeInstanceOf(
      fresh.LedgerUnavailableError
    );
    await expect(adapter.connectLedger()).rejects.toThrow(
      LEDGER_UNAVAILABLE_MESSAGE
    );
    expect(LEDGER_UNAVAILABLE_MESSAGE).toMatch(/Ledger support is unavailable/);
  });

  it("creates independent adapter instances", () => {
    expect(new LedgerAdapter()).not.toBe(new LedgerAdapter());
  });
});
