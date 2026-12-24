import { describe, expect, it } from "vitest";
import {
  stroopsToXlm,
  validateEditLimits,
  valuesFromPolicy,
  xlmToStroops,
} from "./editLimitsValidation";

const NOW = new Date("2026-01-01T00:00:00.000Z");
const FUTURE_DATE = "2027-06-15";
const VALID_VALUES = {
  maxPerTransaction: "10",
  maxTotal: "100",
  expiresAt: FUTURE_DATE,
  allowedMerchants: "",
};

describe("editLimitsValidation", () => {
  it("converts between XLM strings and stroops without precision loss", () => {
    expect(xlmToStroops("10.0000001")).toBe(100_000_001n);
    expect(xlmToStroops("0.00000001")).toBeNull();
    expect(stroopsToXlm(100_000_001n)).toBe("10.0000001");
    expect(stroopsToXlm(0n)).toBe("0");
  });

  it("builds initial form values from an existing policy", () => {
    expect(
      valuesFromPolicy({
        maxPerTransaction: 50_000_000n,
        maxTotal: 500_000_000n,
        expiresAt: "2027-06-15T00:00:00.000Z",
        allowedMerchants: ["m1", "m2"],
      })
    ).toEqual({
      maxPerTransaction: "5",
      maxTotal: "50",
      expiresAt: FUTURE_DATE,
      allowedMerchants: "m1, m2",
    });
  });

  it("accepts valid limits and produces stroop amounts and ISO expiry", () => {
    const result = validateEditLimits(
      { ...VALID_VALUES, allowedMerchants: "merchant-1, merchant-2" },
      NOW
    );

    expect(result.errors).toEqual({});
    expect(result.policy).toEqual({
      maxPerTransaction: "100000000",
      maxTotal: "1000000000",
      allowedMerchants: ["merchant-1", "merchant-2"],
      expiresAt: `${FUTURE_DATE}T00:00:00.000Z`,
    });
  });

  it("clears expiration when expiresAt is blank", () => {
    const result = validateEditLimits({ ...VALID_VALUES, expiresAt: "" }, NOW);
    expect(result.errors).toEqual({});
    expect(result.policy?.expiresAt).toBeNull();
  });

  it("rejects missing, malformed, or non-positive amounts", () => {
    const missing = validateEditLimits(
      { ...VALID_VALUES, maxPerTransaction: "", maxTotal: "" },
      NOW
    );
    expect(missing.errors.maxPerTransaction).toMatch(/required/i);
    expect(missing.errors.maxTotal).toMatch(/required/i);

    const malformed = validateEditLimits(
      { ...VALID_VALUES, maxPerTransaction: "abc", maxTotal: "-5" },
      NOW
    );
    expect(malformed.errors.maxPerTransaction).toMatch(/valid positive amount/i);
    expect(malformed.errors.maxTotal).toMatch(/valid positive amount/i);

    const zero = validateEditLimits(
      { ...VALID_VALUES, maxPerTransaction: "0", maxTotal: "0" },
      NOW
    );
    expect(zero.errors.maxPerTransaction).toMatch(/greater than zero/i);
    expect(zero.errors.maxTotal).toMatch(/greater than zero/i);
  });

  it("rejects maxTotal below maxPerTransaction", () => {
    const result = validateEditLimits(
      { ...VALID_VALUES, maxPerTransaction: "50", maxTotal: "10" },
      NOW
    );
    expect(result.errors.maxTotal).toMatch(/cannot be less/i);
    expect(result.policy).toBeUndefined();
  });

  it("rejects invalid or past expiration dates", () => {
    const past = validateEditLimits(
      { ...VALID_VALUES, expiresAt: "2025-01-01" },
      NOW
    );
    expect(past.errors.expiresAt).toMatch(/in the future/i);

    const invalid = validateEditLimits(
      { ...VALID_VALUES, expiresAt: "not-a-date" },
      NOW
    );
    expect(invalid.errors.expiresAt).toMatch(/valid expiration date/i);
  });

  it("rejects duplicate merchant IDs", () => {
    const result = validateEditLimits(
      { ...VALID_VALUES, allowedMerchants: "m1, m1" },
      NOW
    );
    expect(result.errors.allowedMerchants).toMatch(/duplicate/i);
  });
});
