import { describe, expect, it } from "vitest";
import {
  SEP0007_PAY_PREFIX,
  buildSep0007PayUri,
  isValidStellarAddress,
  validatePaymentAmount,
} from "./sep0007";

const ADDRESS = `G${"A".repeat(55)}`;
const ISSUER = `G${"B".repeat(55)}`;

describe("isValidStellarAddress", () => {
  it("accepts a G-address with 55 base32 characters", () => {
    expect(isValidStellarAddress(ADDRESS)).toBe(true);
    expect(isValidStellarAddress(` ${ADDRESS} `)).toBe(true);
  });

  it("rejects malformed addresses", () => {
    expect(isValidStellarAddress("")).toBe(false);
    expect(isValidStellarAddress("S" + "A".repeat(55))).toBe(false);
    expect(isValidStellarAddress("G123")).toBe(false);
  });
});

describe("validatePaymentAmount", () => {
  it("treats an empty amount as optional", () => {
    expect(validatePaymentAmount("")).toEqual({ ok: true, amount: null });
    expect(validatePaymentAmount("   ")).toEqual({ ok: true, amount: null });
  });

  it("accepts positive amounts with up to 7 decimals", () => {
    expect(validatePaymentAmount("10")).toEqual({ ok: true, amount: "10" });
    expect(validatePaymentAmount("1.2345678")).toEqual({
      ok: true,
      amount: "1.2345678",
    });
  });

  it("rejects zero, negatives, and excess precision", () => {
    expect(validatePaymentAmount("0").ok).toBe(false);
    expect(validatePaymentAmount("-1").ok).toBe(false);
    expect(validatePaymentAmount("1.23456789").ok).toBe(false);
    expect(validatePaymentAmount("abc").ok).toBe(false);
  });
});

describe("buildSep0007PayUri", () => {
  it("builds a destination-only payment URI", () => {
    expect(buildSep0007PayUri({ destination: ADDRESS })).toBe(
      `${SEP0007_PAY_PREFIX}?destination=${encodeURIComponent(ADDRESS)}`
    );
  });

  it("includes an optional amount", () => {
    const uri = buildSep0007PayUri({ destination: ADDRESS, amount: "12.5" });
    expect(uri).toContain("amount=12.5");
    expect(uri.startsWith(`${SEP0007_PAY_PREFIX}?`)).toBe(true);
  });

  it("includes asset details and encodes the network passphrase", () => {
    const uri = buildSep0007PayUri({
      destination: ADDRESS,
      amount: "2",
      assetCode: "usdc",
      assetIssuer: ISSUER,
      memo: "invoice 42",
      networkPassphrase: "Test SDF Network ; September 2015",
    });
    expect(uri).toContain("asset_code=USDC");
    expect(uri).toContain(`asset_issuer=${encodeURIComponent(ISSUER)}`);
    expect(uri).toContain("memo=invoice%2042");
    expect(uri).toContain(
      `network_passphrase=${encodeURIComponent("Test SDF Network ; September 2015")}`
    );
  });

  it("omits XLM asset parameters", () => {
    const uri = buildSep0007PayUri({ destination: ADDRESS, assetCode: "XLM" });
    expect(uri).not.toContain("asset_code");
  });

  it("throws for invalid destinations, amounts, and missing issuers", () => {
    expect(() => buildSep0007PayUri({ destination: "nope" })).toThrow();
    expect(() =>
      buildSep0007PayUri({ destination: ADDRESS, amount: "-3" })
    ).toThrow();
    expect(() =>
      buildSep0007PayUri({ destination: ADDRESS, assetCode: "USDC" })
    ).toThrow(/issuer/i);
  });
});
