/**
 * Yield projection calculator for escrow deposits (#810).
 *
 * Projects potential interest earned while funds are held in Blend escrow.
 * Uses compound interest (daily compounding at the estimated APY) so the
 * projection is more accurate than simple interest over long windows.
 *
 * The `YieldProjectionCalculation` shape is the public contract: callers
 * (UI components, tests) consume this interface, not the internals.
 */

export interface YieldProjectionCalculation {
  principalAmount: number;
  estimatedHoldingDays: number;
  aprPercent: number;
  /** Compound interest earnings before the protocol fee is deducted. */
  grossYieldUsd: number;
  /** Protocol fee withheld from gross yield (PROTOCOL_FEE_PERCENT of grossYieldUsd). */
  protocolFeeUsd: number;
  /** Net yield after the protocol fee: grossYieldUsd − protocolFeeUsd. */
  netYieldUsd: number;
  /**
   * @deprecated Alias for `netYieldUsd`. Kept for backward-compatibility with
   *   existing callers that read `projectedEarningsUsd`.
   */
  projectedEarningsUsd: number;
}

/** Blend estimated APY used for projections (percent). */
export const BLEND_PROJECTION_APR_PERCENT = 4.5;

/**
 * Protocol fee charged on gross yield (percent).
 * Delego retains this share of earned interest; the remainder is the net yield.
 */
export const PROTOCOL_FEE_PERCENT = 10;

/** Days in a year used for daily compounding. */
const DAYS_PER_YEAR = 365;

/** Hard cap on projected holding days (10 years). */
export const MAX_HOLDING_DAYS = 3650;

/** Hard cap on principal to keep float math in a safe range. */
export const MAX_PRINCIPAL_USD = 10_000_000;

/**
 * Project compound interest on `principalAmount` held for
 * `estimatedHoldingDays` at `aprPercent` annual rate.
 *
 * Formula: principal * ((1 + apr/100/DAYS_PER_YEAR) ^ days - 1)
 *
 * Returns zeroed values for non-finite or non-positive inputs so the UI
 * never shows NaN or negative projections.
 */
export function projectYield(input: {
  principalAmount: number;
  estimatedHoldingDays: number;
  aprPercent?: number;
}): YieldProjectionCalculation {
  const principalAmount = Number(input.principalAmount);
  const estimatedHoldingDays = Number(input.estimatedHoldingDays);
  const aprPercent = input.aprPercent ?? BLEND_PROJECTION_APR_PERCENT;

  const zeroed = (p: number, d: number, apr: number): YieldProjectionCalculation => ({
    principalAmount: p,
    estimatedHoldingDays: d,
    aprPercent: apr,
    grossYieldUsd: 0,
    protocolFeeUsd: 0,
    netYieldUsd: 0,
    projectedEarningsUsd: 0,
  });

  if (!Number.isFinite(principalAmount) || principalAmount <= 0) {
    return zeroed(0, 0, Number.isFinite(aprPercent) ? aprPercent : 0);
  }
  if (!Number.isFinite(estimatedHoldingDays) || estimatedHoldingDays <= 0) {
    return zeroed(principalAmount, 0, Number.isFinite(aprPercent) ? aprPercent : 0);
  }
  if (!Number.isFinite(aprPercent) || aprPercent < 0) {
    return zeroed(principalAmount, estimatedHoldingDays, 0);
  }

  const days = Math.min(Math.floor(estimatedHoldingDays), MAX_HOLDING_DAYS);
  const principal = Math.min(principalAmount, MAX_PRINCIPAL_USD);
  const dailyRate = aprPercent / 100 / DAYS_PER_YEAR;
  const rawGross = principal * (Math.pow(1 + dailyRate, days) - 1);
  const grossYieldUsd = Number.isFinite(rawGross)
    ? Math.round(rawGross * 100) / 100
    : 0;
  const protocolFeeUsd = Math.round(grossYieldUsd * (PROTOCOL_FEE_PERCENT / 100) * 100) / 100;
  const netYieldUsd = Math.round((grossYieldUsd - protocolFeeUsd) * 100) / 100;

  return {
    principalAmount: principal,
    estimatedHoldingDays: days,
    aprPercent,
    grossYieldUsd,
    protocolFeeUsd,
    netYieldUsd,
    projectedEarningsUsd: netYieldUsd,
  };
}

/** Default holding days shown by the calculator slider (30). */
export const DEFAULT_HOLDING_DAYS = 30;

/** Minimum holding days on the slider (7). */
export const MIN_HOLDING_DAYS = 7;

/** Maximum holding days on the slider (90). */
export const SLIDER_MAX_HOLDING_DAYS = 90;

/**
 * Risk disclaimer shown next to the projection. Yield from a third-party
 * Soroban protocol is an estimate, not a guarantee.
 */
export const YIELD_PROJECTION_DISCLAIMER =
  "Projected earnings are estimates based on Blend's current ~4.5% APY. Actual yield varies with protocol utilization and is not guaranteed. Supplying escrowed funds to Blend uses a third-party Soroban smart contract that can fail.";
