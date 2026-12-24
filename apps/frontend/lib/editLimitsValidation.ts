import type { UpdateDelegationInput } from "@delegolabs/types";

export interface EditLimitsFormValues {
  maxPerTransaction: string;
  maxTotal: string;
  expiresAt: string;
  allowedMerchants: string;
}

export interface EditLimitsErrors {
  maxPerTransaction?: string;
  maxTotal?: string;
  expiresAt?: string;
  allowedMerchants?: string;
}

export type EditLimitsPolicy = NonNullable<UpdateDelegationInput["policy"]>;

const STROOPS_PER_XLM = 10_000_000n;

export function xlmToStroops(value: string): bigint | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,7})?$/.test(trimmed)) return null;
  const [whole, fraction = ""] = trimmed.split(".");
  return BigInt(whole) * STROOPS_PER_XLM + BigInt(fraction.padEnd(7, "0"));
}

export function stroopsToXlm(stroops: bigint | string | number | null | undefined): string {
  let amount: bigint;
  try {
    amount = BigInt(stroops ?? 0n);
  } catch {
    return "0";
  }
  const whole = amount / STROOPS_PER_XLM;
  const fraction = (amount % STROOPS_PER_XLM)
    .toString()
    .padStart(7, "0")
    .replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

export function valuesFromPolicy(policy: {
  maxPerTransaction: bigint | string | number;
  maxTotal: bigint | string | number;
  expiresAt?: string | null;
  allowedMerchants?: string[];
}): EditLimitsFormValues {
  return {
    maxPerTransaction: stroopsToXlm(policy.maxPerTransaction),
    maxTotal: stroopsToXlm(policy.maxTotal),
    expiresAt: policy.expiresAt ? policy.expiresAt.split("T")[0] : "",
    allowedMerchants: (policy.allowedMerchants ?? []).join(", "),
  };
}

export function validateEditLimits(
  values: EditLimitsFormValues,
  now: Date = new Date()
): { errors: EditLimitsErrors; policy?: EditLimitsPolicy } {
  const errors: EditLimitsErrors = {};

  const maxPerTransactionStroops = xlmToStroops(values.maxPerTransaction);
  if (!values.maxPerTransaction.trim()) {
    errors.maxPerTransaction = "Max per transaction is required";
  } else if (maxPerTransactionStroops === null) {
    errors.maxPerTransaction = "Enter a valid positive amount with up to 7 decimal places";
  } else if (maxPerTransactionStroops <= 0n) {
    errors.maxPerTransaction = "Max per transaction must be greater than zero";
  }

  const maxTotalStroops = xlmToStroops(values.maxTotal);
  if (!values.maxTotal.trim()) {
    errors.maxTotal = "Max total is required";
  } else if (maxTotalStroops === null) {
    errors.maxTotal = "Enter a valid positive amount with up to 7 decimal places";
  } else if (maxTotalStroops <= 0n) {
    errors.maxTotal = "Max total must be greater than zero";
  } else if (
    maxPerTransactionStroops !== null &&
    maxTotalStroops < maxPerTransactionStroops
  ) {
    errors.maxTotal = "Max total cannot be less than max per transaction";
  }

  let expiresAtIso: string | undefined;
  const expiresAt = values.expiresAt.trim();
  if (expiresAt) {
    const parsed = new Date(expiresAt);
    if (Number.isNaN(parsed.getTime())) {
      errors.expiresAt = "Enter a valid expiration date";
    } else if (parsed.getTime() <= now.getTime()) {
      errors.expiresAt = "Expiration date must be in the future";
    } else {
      expiresAtIso = parsed.toISOString();
    }
  }

  const merchants = values.allowedMerchants
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (new Set(merchants).size !== merchants.length) {
    errors.allowedMerchants = "Duplicate merchant IDs are not allowed";
  }

  if (Object.keys(errors).length > 0 || maxPerTransactionStroops === null || maxTotalStroops === null) {
    return { errors };
  }

  return {
    errors,
    policy: {
      maxPerTransaction: maxPerTransactionStroops.toString(),
      maxTotal: maxTotalStroops.toString(),
      allowedMerchants: merchants,
      expiresAt: expiresAtIso ?? null,
    },
  };
}
