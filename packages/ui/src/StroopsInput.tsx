import type { InputHTMLAttributes } from "react";
import { useState } from "react";
import { stroopsHelperText } from "./formatAmount.js";

/** Display unit for the stroops input: the asset unit (e.g. XLM) or raw stroops. */
export type StroopsInputUnit = "asset" | "stroops";

/** Props accepted by the stroops/XLM conversion input. */
export interface StroopsInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "onChange" | "value"
> {
  /** Current value in stroops (bigint) */
  value?: bigint;
  /** Callback when value changes - emits stroops as bigint */
  onChange?: (stroops: bigint) => void;
  /** Currency symbol to display (default: 'XLM') */
  currencySymbol?: string;
  /** Number of decimal places for stroops conversion (default: 7) */
  decimals?: number;
  /** Error message to display */
  error?: string;
  /** Show the raw stroops count as helper text below the input (FE-039, default: false) */
  showStroopsHint?: boolean;
  /** Quick-fill amounts, expressed in whole asset units (e.g. XLM). Omit to hide the chips. */
  presets?: readonly number[];
  /** Maximum spendable balance in stroops. Enables the Max quick-fill chip. */
  maxBalanceStroops?: bigint;
  /** Show the asset/stroops unit toggle (default: false). */
  showUnitToggle?: boolean;
  /** Controlled display unit. Defaults to "asset". */
  unit?: StroopsInputUnit;
  /** Called when the user switches display units. */
  onUnitChange?: (unit: StroopsInputUnit) => void;
}

/** Quick-fill amounts used by callers that opt into presets. */
export const DEFAULT_STROOPS_INPUT_PRESETS: readonly number[] = [10, 50, 100];

/** Formats stroops as an asset amount without going through floating point. */
function stroopsToAsset(stroops: bigint, decimals: number): string {
  const negative = stroops < 0n;
  const digits = (negative ? -stroops : stroops)
    .toString()
    .padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals) || "0";
  const fraction = digits.slice(digits.length - decimals).replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}

/** Parses an asset amount exactly, returning null when the input is invalid. */
function parseAssetToStroops(input: string, decimals: number): bigint | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed === ".") return 0n;
  if (!/^\d*\.?\d*$/.test(trimmed)) return null;
  const [whole = "", fraction = ""] = trimmed.split(".");
  if (fraction.length > decimals) return null;
  const stroopsStr = (whole || "0") + fraction.padEnd(decimals, "0");
  return BigInt(stroopsStr);
}

function parseStroops(input: string): bigint | null {
  if (!/^\d*$/.test(input)) return null;
  return input === "" ? 0n : BigInt(input);
}

function presetToStroops(preset: number, decimals: number): bigint | null {
  if (!Number.isFinite(preset) || preset < 0) return null;
  return parseAssetToStroops(preset.toFixed(decimals), decimals);
}

function formatStroopsValue(
  stroops: bigint,
  unit: StroopsInputUnit,
  decimals: number
): string {
  return unit === "stroops" ? stroops.toString() : stroopsToAsset(stroops, decimals);
}

/** Input component for XLM/Stroops conversion with validation */
export function StroopsInput({
  value,
  onChange,
  currencySymbol = "XLM",
  decimals = 7,
  error,
  disabled,
  showStroopsHint = false,
  presets,
  maxBalanceStroops,
  showUnitToggle = false,
  unit,
  onUnitChange,
  onBlur,
  style,
  ...props
}: StroopsInputProps) {
  const [internalValue, setInternalValue] = useState<string>("");
  const [internalUnit, setInternalUnit] = useState<StroopsInputUnit>("asset");
  const isControlled = value !== undefined;
  const activeUnit = unit ?? internalUnit;
  const unitSymbol = activeUnit === "asset" ? currencySymbol : "stroops";

  const displayValue = isControlled
    ? formatStroopsValue(value, activeUnit, decimals)
    : internalValue;
  const currentStroops = isControlled
    ? value
    : activeUnit === "asset"
      ? parseAssetToStroops(internalValue, decimals) ?? 0n
      : parseStroops(internalValue) ?? 0n;

  const applyStroops = (stroops: bigint) => {
    if (!isControlled) {
      setInternalValue(formatStroopsValue(stroops, activeUnit, decimals));
    }
    onChange?.(stroops);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputValue = e.target.value;

    if (activeUnit === "stroops") {
      if (inputValue === "") {
        if (!isControlled) setInternalValue("");
        onChange?.(0n);
        return;
      }
      if (!/^\d*$/.test(inputValue)) {
        return;
      }
      if (!isControlled) setInternalValue(inputValue);
      const stroops = parseStroops(inputValue);
      if (stroops !== null) onChange?.(stroops);
      return;
    }

    if (inputValue === "" || inputValue === ".") {
      if (!isControlled) setInternalValue("");
      onChange?.(0n);
      return;
    }

    if (!/^\d*\.?\d*$/.test(inputValue)) {
      return;
    }

    if (inputValue.includes(".")) {
      const [, fractional] = inputValue.split(".");
      if (fractional && fractional.length > decimals) {
        return;
      }
    }

    if (!isControlled) setInternalValue(inputValue);
    const stroops = parseAssetToStroops(inputValue, decimals);
    if (stroops !== null) onChange?.(stroops);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    if (activeUnit === "asset" && e.target.value && e.target.value !== ".") {
      const stroops = parseAssetToStroops(e.target.value, decimals);
      if (stroops !== null) {
        const formatted = stroopsToAsset(stroops, decimals);
        if (!isControlled) setInternalValue(formatted);
        e.target.value = formatted;
      }
    }
    onBlur?.(e);
  };

  const switchUnit = (next: StroopsInputUnit) => {
    if (next === activeUnit) return;
    if (!isControlled && internalValue !== "") {
      const stroops =
        activeUnit === "asset"
          ? parseAssetToStroops(internalValue, decimals) ?? 0n
          : parseStroops(internalValue) ?? 0n;
      setInternalValue(formatStroopsValue(stroops, next, decimals));
    }
    if (unit === undefined) setInternalUnit(next);
    onUnitChange?.(next);
  };

  const presetOptions = (presets ?? [])
    .map((preset) => ({ preset, stroops: presetToStroops(preset, decimals) }))
    .filter(
      (option): option is { preset: number; stroops: bigint } =>
        option.stroops !== null
    );

  const maxStroops =
    typeof maxBalanceStroops === "bigint" && maxBalanceStroops >= 0n
      ? maxBalanceStroops
      : null;
  const showMax = maxBalanceStroops !== undefined;
  const showQuickAmounts = presetOptions.length > 0 || showMax;

  return (
    <div style={{ position: "relative" }}>
      <div style={{ position: "relative" }}>
        <input
          type="text"
          inputMode={activeUnit === "stroops" ? "numeric" : "decimal"}
          value={displayValue}
          onChange={handleChange}
          onBlur={handleBlur}
          disabled={disabled}
          aria-label={`Amount in ${unitSymbol}`}
          aria-invalid={!!error}
          {...props}
          style={{
            ...style,
            paddingRight: activeUnit === "stroops" ? "5.25rem" : "3rem",
          }}
        />
        <div
          style={{
            position: "absolute",
            right: "0.75rem",
            top: "50%",
            transform: "translateY(-50%)",
            pointerEvents: "none",
            color: "var(--color-text-muted, #666)",
            fontSize: "0.875rem",
            fontWeight: 500,
          }}
        >
          {unitSymbol}
        </div>
      </div>
      {error && (
        <div
          role="alert"
          style={{
            fontSize: "0.875rem",
            color: "var(--color-error-text, #dc2626)",
            marginTop: "0.25rem",
          }}
        >
          {error}
        </div>
      )}
      {showStroopsHint && !error && (
        <div style={{ fontSize: "0.75rem", color: "var(--color-text-tertiary, #4b5563)", marginTop: "0.25rem" }}>
          {stroopsHelperText(currentStroops)}
        </div>
      )}
      {showUnitToggle && (
        <div
          role="group"
          aria-label="Amount unit"
          style={{ display: "flex", gap: "0.25rem", marginTop: "0.375rem" }}
        >
          {(["asset", "stroops"] as const).map((option) => {
            const active = activeUnit === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                onClick={() => switchUnit(option)}
                disabled={disabled}
                style={{
                  padding: "0.125rem 0.5rem",
                  borderRadius: "9999px",
                  border: `1px solid ${
                    active
                      ? "var(--color-accent, #2563eb)"
                      : "var(--color-border, #d1d5db)"
                  }`,
                  background: active
                    ? "var(--color-accent, #2563eb)"
                    : "var(--color-bg-card, #fff)",
                  color: active
                    ? "var(--color-accent-contrast, #fff)"
                    : "var(--color-text-secondary, #374151)",
                  fontSize: "0.6875rem",
                  fontWeight: 600,
                  cursor: disabled ? "not-allowed" : "pointer",
                }}
              >
                {option === "asset" ? currencySymbol : "stroops"}
              </button>
            );
          })}
        </div>
      )}
      {showQuickAmounts && (
        <div
          role="group"
          aria-label="Quick amounts"
          style={{ display: "flex", gap: "0.25rem", flexWrap: "wrap", marginTop: "0.375rem" }}
        >
          {presetOptions.map(({ preset, stroops }) => (
            <button
              key={preset}
              type="button"
              onClick={() => applyStroops(stroops)}
              disabled={disabled}
              title={`Set amount to ${preset} ${currencySymbol}`}
              style={{
                padding: "0.125rem 0.5rem",
                borderRadius: "9999px",
                border: "1px solid var(--color-border, #d1d5db)",
                background: "var(--color-bg-card, #fff)",
                color: "var(--color-text-secondary, #374151)",
                fontSize: "0.6875rem",
                fontWeight: 600,
                cursor: disabled ? "not-allowed" : "pointer",
              }}
            >
              {preset}
            </button>
          ))}
          {showMax && (
            <button
              type="button"
              onClick={() => maxStroops !== null && applyStroops(maxStroops)}
              disabled={disabled || maxStroops === null}
              title={
                maxStroops === null
                  ? "Maximum balance unavailable"
                  : `Set amount to maximum balance (${formatStroopsValue(maxStroops, activeUnit, decimals)} ${unitSymbol})`
              }
              style={{
                padding: "0.125rem 0.5rem",
                borderRadius: "9999px",
                border: "1px solid var(--color-border, #d1d5db)",
                background: "var(--color-bg-card, #fff)",
                color:
                  maxStroops === null
                    ? "var(--color-text-muted, #9ca3af)"
                    : "var(--color-text-secondary, #374151)",
                fontSize: "0.6875rem",
                fontWeight: 600,
                cursor: disabled || maxStroops === null ? "not-allowed" : "pointer",
              }}
            >
              Max
            </button>
          )}
        </div>
      )}
    </div>
  );
}
