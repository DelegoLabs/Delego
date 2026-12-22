import type { LedgerConnectionState } from "@delegolabs/types";
import { StrKey } from "@stellar/stellar-sdk";
import type { StellarWalletAdapter } from "./types";

export const DEFAULT_LEDGER_BIP32_PATH = "44'/148'/0'";

/**
 * Shown when the optional Ledger packages are not part of the installed
 * dependency tree. `next.config.ts` aliases unresolved Ledger packages to an
 * empty module, so the build stays warning-free and this adapter reports a
 * readable error instead of a bundler "module not found" stack.
 */
export const LEDGER_UNAVAILABLE_MESSAGE =
  "Ledger support is unavailable in this build. Install @ledgerhq/hw-transport-webhid and @ledgerhq/hw-app-str, then reload the page.";

export class LedgerUnavailableError extends Error {
  constructor(message: string = LEDGER_UNAVAILABLE_MESSAGE) {
    super(message);
    this.name = "LedgerUnavailableError";
  }
}

/**
 * Local shapes for the parts of the Ledger packages this adapter uses.
 *
 * The packages are optional dependencies, so the adapter must not import their
 * types at the top level: a missing package would then fail type-checking for
 * every consumer of the wallet layer. These structural types keep the adapter
 * self-contained.
 */
interface LedgerTransport {
  close(): Promise<void> | void;
  deviceModel?: { id?: string } | null;
}

interface LedgerTransportConstructor {
  create(): Promise<LedgerTransport>;
}

interface LedgerStrApp {
  getPublicKey(
    path: string,
    display?: boolean
  ): Promise<{ rawPublicKey?: Buffer; publicKey?: string }>;
  signTransaction(
    path: string,
    transaction: Buffer
  ): Promise<{ signature?: Buffer }>;
  signHash(path: string, hash: Buffer): Promise<{ signature?: Buffer }>;
}

type LedgerStrAppConstructor = new (transport: LedgerTransport) => LedgerStrApp;

interface LedgerModules {
  TransportWebHID: LedgerTransportConstructor;
  StrApp: LedgerStrAppConstructor;
}

/**
 * Loads both Ledger packages together, returning `null` when they are not
 * available (not installed, blocked by the bundler, or failed to load). The
 * dynamic imports stay guarded so unsupported browsers and builds without the
 * optional packages keep working.
 */
async function loadLedgerModules(): Promise<LedgerModules | null> {
  try {
    const [transportModule, strModule] = await Promise.all([
      import("@ledgerhq/hw-transport-webhid"),
      import("@ledgerhq/hw-app-str"),
    ]);
    const TransportWebHID = transportModule?.default as unknown as
      LedgerTransportConstructor | undefined;
    const StrApp = strModule?.default as unknown as
      LedgerStrAppConstructor | undefined;
    if (
      typeof TransportWebHID?.create !== "function" ||
      typeof StrApp !== "function"
    ) {
      return null;
    }
    return { TransportWebHID, StrApp };
  } catch {
    return null;
  }
}

export class LedgerAdapter implements StellarWalletAdapter {
  readonly id = "ledger";
  readonly name = "Ledger Hardware Wallet";
  readonly icon = "ledger";
  readonly installUrl = "https://www.ledger.com/";

  private bip32Path = DEFAULT_LEDGER_BIP32_PATH;
  private transport: LedgerTransport | null = null;
  private appStr: LedgerStrApp | null = null;
  private connectedPublicKey: string | null = null;
  private deviceModelName: string | undefined = undefined;

  async detect(): Promise<boolean> {
    if (typeof window === "undefined" || typeof navigator === "undefined") {
      return false;
    }
    return "hid" in navigator;
  }

  async isAvailable(): Promise<boolean> {
    return this.detect();
  }

  async getAddress(): Promise<string | null> {
    return this.connectedPublicKey;
  }

  async getNetwork(): Promise<{
    network: string | null;
    networkPassphrase: string | null;
  } | null> {
    return { network: "PUBLIC", networkPassphrase: null };
  }

  async connectLedger(
    bipPath: string = DEFAULT_LEDGER_BIP32_PATH
  ): Promise<LedgerConnectionState> {
    const available = await this.isAvailable();
    if (!available) {
      throw new Error("WebHID is not supported in this browser environment.");
    }

    const modules = await loadLedgerModules();
    if (!modules) {
      throw new LedgerUnavailableError();
    }

    try {
      const transport = await modules.TransportWebHID.create();
      this.transport = transport;
      const appStr = new modules.StrApp(transport);
      this.appStr = appStr;
      this.bip32Path = bipPath;

      const res = await appStr.getPublicKey(this.bip32Path);
      const publicKey = res.rawPublicKey
        ? StrKey.encodeEd25519PublicKey(res.rawPublicKey)
        : res.publicKey;
      if (typeof publicKey !== "string") {
        throw new Error("Failed to retrieve public key from Ledger device.");
      }

      this.connectedPublicKey = publicKey;
      const deviceModel = transport.deviceModel;
      this.deviceModelName =
        typeof deviceModel === "object" &&
        deviceModel !== null &&
        typeof deviceModel.id === "string"
          ? deviceModel.id
          : "Ledger Device";

      return {
        isConnected: true,
        bip32Path: this.bip32Path,
        publicKey: this.connectedPublicKey,
        deviceModel: this.deviceModelName,
        isAppOpen: true,
      };
    } catch (err) {
      await this.disconnect();
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("0x6804") || msg.includes("locked")) {
        throw new Error(
          "Ledger device is locked. Please unlock your device and try again."
        );
      }
      if (msg.includes("0x6700") || msg.includes("App")) {
        throw new Error(
          "Stellar app is not open on Ledger device. Please open the Stellar app."
        );
      }
      throw new Error(`Ledger connection error: ${msg}`);
    }
  }

  async connect(): Promise<string> {
    const state = await this.connectLedger(this.bip32Path);
    if (!state.publicKey) {
      throw new Error("Failed to connect to Ledger device.");
    }
    return state.publicKey;
  }

  async disconnect(): Promise<void> {
    if (this.transport) {
      try {
        await this.transport.close();
      } catch {
        // ignore disconnect errors
      }
    }
    this.transport = null;
    this.appStr = null;
    this.connectedPublicKey = null;
    this.deviceModelName = undefined;
  }

  async getPublicKey(): Promise<string> {
    if (this.connectedPublicKey) {
      return this.connectedPublicKey;
    }
    const state = await this.connectLedger(this.bip32Path);
    if (!state.publicKey) {
      throw new Error("No public key available on Ledger device.");
    }
    return state.publicKey;
  }

  async signTransaction(
    xdr: string,
    _opts?: { networkPassphrase?: string }
  ): Promise<string> {
    if (!this.appStr) {
      await this.connect();
    }
    const appStr = this.appStr;
    if (!appStr) {
      throw new Error("Failed to connect to Ledger device.");
    }

    try {
      const result = await appStr.signTransaction(
        this.bip32Path,
        Buffer.from(xdr, "base64")
      );
      if (!result || !result.signature) {
        throw new Error("Transaction signing was rejected on Ledger device.");
      }
      return result.signature.toString("base64");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes("0x6985") ||
        msg.includes("denied") ||
        msg.includes("rejected")
      ) {
        throw new Error(
          "Transaction signing was rejected on the Ledger device."
        );
      }
      throw new Error(`Ledger signing error: ${msg}`);
    }
  }

  async signBlob(blob: Uint8Array): Promise<Uint8Array> {
    if (!this.appStr) {
      await this.connect();
    }
    const appStr = this.appStr;
    if (!appStr) {
      throw new Error("Failed to connect to Ledger device.");
    }

    try {
      const result = await appStr.signHash(this.bip32Path, Buffer.from(blob));
      if (!result || !result.signature) {
        throw new Error("Blob signing was rejected on Ledger device.");
      }
      return new Uint8Array(result.signature);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Ledger blob signing error: ${msg}`);
    }
  }
}

export const ledgerAdapter = new LedgerAdapter();
