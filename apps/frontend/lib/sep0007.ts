/**
 * SEP-0007 `pay` URI helpers (#1344).
 *
 * Builds the `web+stellar:pay` links that mobile Stellar wallets (Lobstr,
 * Solar, …) can scan to pre-fill a payment to the connected account.
 *
 * @see https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0007.md
 */

/** Prefix shared by every SEP-0007 payment request. */
export const SEP0007_PAY_PREFIX = "web+stellar:pay";

/** Stellar ed25519 public keys are `G` followed by 55 base32 characters. */
const STELLAR_ADDRESS_RE = /^G[A-Z2-7]{55}$/;

/** Amounts use at most 7 decimal places (1 stroop = 0.0000001). */
const AMOUNT_RE = /^\d+(?:\.\d{1,7})?$/;

export function isValidStellarAddress(value: string): boolean {
  return STELLAR_ADDRESS_RE.test(value.trim());
}

export type AmountValidation =
  { ok: true; amount: string | null } | { ok: false; error: string };

/**
 * Validates an optional payment amount. An empty string means "no amount"
 * (the sender picks it), while anything non-numeric, negative or finer than a
 * stroop is rejected with a user-facing message.
 */
export function validatePaymentAmount(raw: string): AmountValidation {
  const trimmed = raw.trim();
  if (trimmed === "") return { ok: true, amount: null };

  if (!AMOUNT_RE.test(trimmed)) {
    return {
      ok: false,
      error: "Enter a positive amount with up to 7 decimal places.",
    };
  }

  if (Number(trimmed) <= 0) {
    return { ok: false, error: "Amount must be greater than zero." };
  }

  return { ok: true, amount: trimmed };
}

export interface Sep0007PayParams {
  /** Recipient Stellar account (required). */
  destination: string;
  /** Optional amount in the destination asset. */
  amount?: string | null;
  /** Asset code; omit or use "XLM" for the native asset. */
  assetCode?: string;
  /** Asset issuer; required when `assetCode` is not XLM. */
  assetIssuer?: string;
  /** Optional memo (text). */
  memo?: string;
  /** Include a testnet passphrase so wallets stay on the right network. */
  networkPassphrase?: string;
}

/**
 * Builds a SEP-0007 `web+stellar:pay` URI. Throws when the destination or the
 * supplied amount is invalid so callers can surface the message directly.
 */
export function buildSep0007PayUri({
  destination,
  amount,
  assetCode,
  assetIssuer,
  memo,
  networkPassphrase,
}: Sep0007PayParams): string {
  const dest = destination.trim();
  if (!isValidStellarAddress(dest)) {
    throw new Error("A valid Stellar public key is required.");
  }

  const params: string[] = [`destination=${encodeURIComponent(dest)}`];

  const validation = validatePaymentAmount(amount ?? "");
  if (!validation.ok) throw new Error(validation.error);
  if (validation.amount) {
    params.push(`amount=${encodeURIComponent(validation.amount)}`);
  }

  const code = assetCode?.trim().toUpperCase();
  if (code && code !== "XLM") {
    if (!assetIssuer?.trim()) {
      throw new Error("An asset issuer is required for non-native assets.");
    }
    params.push(`asset_code=${encodeURIComponent(code)}`);
    params.push(`asset_issuer=${encodeURIComponent(assetIssuer.trim())}`);
  }

  if (memo?.trim()) {
    params.push(`memo=${encodeURIComponent(memo.trim())}`);
  }

  if (networkPassphrase?.trim()) {
    params.push(
      `network_passphrase=${encodeURIComponent(networkPassphrase.trim())}`
    );
  }

  return `${SEP0007_PAY_PREFIX}?${params.join("&")}`;
}
