import { useId, useState, type CSSProperties } from "react";

/** Priority fee tier. Standard is p50, Fast is p95, Urgent is p99. */
export type FeeTier = "standard" | "fast" | "urgent";

/** One selectable tier with the live fee quote and an inclusion estimate. */
export interface FeeTierOption {
  tier: FeeTier;
  label: string;
  /** Fee in stroops, as a decimal string. */
  feeStroops: string;
  estimatedSeconds: number;
}

/** XLM→fiat conversion supplied by the caller's exchange-rate source. */
export interface FeeSelectorFiatRate {
  /** Fiat value of 1 XLM. */
  xlmUsdRate: number;
  /** ISO 4217 currency code used for display (default: "USD"). */
  currency?: string;
  /** Epoch millis the rate was captured, used to detect stale data. */
  updatedAt?: number;
  /** Explicit staleness flag from the rate source (e.g. a fallback rate). */
  isStale?: boolean;
}

export interface FeeSelectorProps {
  selectedTier: FeeTier;
  onChange: (tier: FeeTier) => void;
  /**
   * Live percentile quotes. When omitted, the three tiers still render and
   * Fast stays marked as the recommended default.
   */
  options?: FeeTierOption[];
  /**
   * Optional XLM→fiat conversion. When omitted (or invalid) no fiat estimate
   * is shown, so the selector never invents a rate.
   */
  fiatRate?: FeeSelectorFiatRate;
  /** Convenience explicit value of 1 XLM in USD; same as `fiatRate={{ xlmUsdRate }}`. */
  xlmUsdRate?: number;
  /** Age after which `fiatRate.updatedAt` is treated as stale (default: 5 min). */
  fiatRateStaleAfterMs?: number;
  /** Approximate ledger close time shown beside every tier (default: 5 seconds). */
  ledgerConfirmationSeconds?: number;
  /** BCP-47 locale for the fiat estimate formatting. */
  locale?: string;
}

const TIERS: readonly { tier: FeeTier; label: string }[] = [
  { tier: "standard", label: "Standard (p50)" },
  { tier: "fast", label: "Fast (p95)" },
  { tier: "urgent", label: "Urgent (p99)" },
];

const RECOMMENDED_TIER: FeeTier = "fast";
const STROOPS_PER_XLM = 10_000_000;
const DEFAULT_LEDGER_CONFIRMATION_SECONDS = 5;
const DEFAULT_FIAT_RATE_STALE_AFTER_MS = 5 * 60 * 1000;

function isValidFiatRate(rate: FeeSelectorFiatRate | undefined): rate is FeeSelectorFiatRate {
  return Boolean(rate && Number.isFinite(rate.xlmUsdRate) && rate.xlmUsdRate > 0);
}

function fiatIsStale(rate: FeeSelectorFiatRate, staleAfterMs: number): boolean {
  if (rate.isStale) return true;
  if (rate.updatedAt === undefined) return false;
  if (!Number.isFinite(rate.updatedAt)) return true;
  return Date.now() - rate.updatedAt > staleAfterMs;
}

function fiatCurrency(rate: FeeSelectorFiatRate): string | null {
  const currency = (rate.currency ?? "USD").toUpperCase();
  return /^[A-Z]{3}$/.test(currency) ? currency : null;
}

/** Converts a stroops fee into a fiat estimate, or null when data is unusable. */
function feeFiatText(
  feeStroops: string,
  rate: FeeSelectorFiatRate,
  locale?: string
): string | null {
  const stroops = Number(feeStroops);
  if (!Number.isFinite(stroops) || stroops < 0) return null;
  const currency = fiatCurrency(rate);
  if (!currency) return null;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumSignificantDigits: 3,
    }).format((stroops / STROOPS_PER_XLM) * rate.xlmUsdRate);
  } catch {
    return null;
  }
}

function formatRate(rate: FeeSelectorFiatRate, locale?: string): string | null {
  const currency = fiatCurrency(rate);
  if (!currency) return null;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      maximumSignificantDigits: 4,
    }).format(rate.xlmUsdRate);
  } catch {
    return null;
  }
}

/**
 * Segmented slider for choosing a Stellar priority fee tier.
 * Callers should pass `selectedTier="fast"` initially — Fast (p95) is the
 * recommended default.
 */
export function FeeSelector({
  selectedTier,
  onChange,
  options,
  fiatRate,
  xlmUsdRate,
  fiatRateStaleAfterMs = DEFAULT_FIAT_RATE_STALE_AFTER_MS,
  ledgerConfirmationSeconds = DEFAULT_LEDGER_CONFIRMATION_SECONDS,
  locale,
}: FeeSelectorProps) {
  const name = useId();
  const tooltipId = useId();
  const [focused, setFocused] = useState<FeeTier | null>(null);
  const [tooltipOpen, setTooltipOpen] = useState(false);

  const effectiveFiatRate =
    fiatRate ?? (xlmUsdRate === undefined ? undefined : { xlmUsdRate, currency: "USD" });
  const fiatValid = isValidFiatRate(effectiveFiatRate);
  const stale = fiatValid
    ? fiatIsStale(effectiveFiatRate, fiatRateStaleAfterMs)
    : false;
  const rateText = fiatValid ? formatRate(effectiveFiatRate, locale) : null;

  let tooltipText: string | null = null;
  if (effectiveFiatRate) {
    if (!fiatValid || !rateText) {
      tooltipText =
        "Fiat estimates are unavailable because the XLM exchange rate is missing or invalid.";
    } else {
      const parts = [
        `Fiat estimates convert the XLM network fee using 1 XLM = ${rateText}.`,
        "Fees are charged in XLM, so the fiat value is approximate and may change before the transaction is submitted.",
      ];
      if (stale) {
        parts.push("This exchange rate may be out of date, so treat the estimate as a rough guide.");
      }
      if (
        effectiveFiatRate.updatedAt !== undefined &&
        Number.isFinite(effectiveFiatRate.updatedAt)
      ) {
        parts.push(
          `Rate captured ${new Date(effectiveFiatRate.updatedAt).toLocaleString(locale)}.`
        );
      }
      tooltipText = parts.join(" ");
    }
  }

  return (
    <div role="radiogroup" aria-label="Priority fee tier">
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gap: "0.25rem",
          padding: "0.25rem",
          borderRadius: "0.75rem",
          background: "#f3f4f6",
        }}
      >
        {TIERS.map((tier) => {
          const option = options?.find((item) => item.tier === tier.tier);
          const checked = selectedTier === tier.tier;
          const recommended = tier.tier === RECOMMENDED_TIER;
          const fiat =
            option && fiatValid
              ? feeFiatText(option.feeStroops, effectiveFiatRate, locale)
              : null;
          return (
            <label
              key={tier.tier}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: "0.125rem",
                margin: 0,
                padding: "0.5rem 0.625rem",
                borderRadius: "0.5rem",
                cursor: "pointer",
                background: checked ? "#2563eb" : "transparent",
                color: checked ? "#ffffff" : "#111827",
                transition: "background 0.18s ease, color 0.18s ease",
                outline: focused === tier.tier ? "2px solid #1d4ed8" : "none",
                outlineOffset: "2px",
              }}
            >
              <input
                type="radio"
                name={name}
                value={tier.tier}
                checked={checked}
                onChange={() => onChange(tier.tier)}
                onFocus={() => setFocused(tier.tier)}
                onBlur={() => setFocused(null)}
                style={visuallyHidden}
              />
              <span style={{ fontSize: "0.8125rem", fontWeight: 600 }}>
                {option?.label || tier.label}
              </span>
              {recommended && (
                <span style={{ fontSize: "0.6875rem", fontWeight: 600 }}>
                  Recommended
                </span>
              )}
              {option && (
                <span style={{ fontSize: "0.75rem", fontVariantNumeric: "tabular-nums" }}>
                  {option.feeStroops} stroops · ~{option.estimatedSeconds}s
                </span>
              )}
              <span
                style={{
                  fontSize: "0.6875rem",
                  color: checked ? "#dbeafe" : "#4b5563",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                ~{ledgerConfirmationSeconds}s ledger confirmation
              </span>
              {fiat && (
                <span
                  aria-describedby={tooltipText ? tooltipId : undefined}
                  style={{
                    fontSize: "0.6875rem",
                    color: checked ? "#dbeafe" : "#4b5563",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  ≈ {fiat}
                  {stale ? " (stale)" : ""}
                </span>
              )}
            </label>
          );
        })}
      </div>

      {effectiveFiatRate && tooltipText && (
        <div style={{ position: "relative", marginTop: "0.5rem" }}>
          <button
            type="button"
            aria-label="About fiat fee estimates"
            aria-describedby={tooltipId}
            onMouseEnter={() => setTooltipOpen(true)}
            onMouseLeave={() => setTooltipOpen(false)}
            onFocus={() => setTooltipOpen(true)}
            onBlur={() => setTooltipOpen(false)}
            style={{
              width: "1.125rem",
              height: "1.125rem",
              borderRadius: "9999px",
              border: "1px solid #9ca3af",
              background: "#fff",
              color: "#4b5563",
              fontSize: "0.6875rem",
              fontWeight: 700,
              lineHeight: 1,
              cursor: "help",
            }}
          >
            i
          </button>
          <div
            id={tooltipId}
            role="tooltip"
            style={tooltipOpen ? tooltipStyle : visuallyHidden}
          >
            {tooltipText}
          </div>
        </div>
      )}
    </div>
  );
}

const visuallyHidden: CSSProperties = {
  position: "absolute",
  width: "1px",
  height: "1px",
  padding: 0,
  margin: "-1px",
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  border: 0,
};

const tooltipStyle: CSSProperties = {
  position: "absolute",
  left: 0,
  top: "1.5rem",
  zIndex: 10,
  width: "min(18rem, 80vw)",
  padding: "0.5rem 0.625rem",
  borderRadius: "0.375rem",
  background: "#111827",
  color: "#f9fafb",
  fontSize: "0.6875rem",
  lineHeight: 1.4,
  boxShadow: "0 4px 12px rgba(0, 0, 0, 0.2)",
};
