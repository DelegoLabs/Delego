"use client";

import { Button } from "@delegolabs/ui";
import type { ApprovalDecisionType } from "../../lib/approvals";

/** Raw (string) filter state, mirrored 1:1 to the URL query string. */
export interface ApprovalHistoryFilterValues {
  /** ISO date `YYYY-MM-DD`, or "" for no lower bound. */
  from: string;
  /** ISO date `YYYY-MM-DD`, or "" for no upper bound. */
  to: string;
  decision: "" | ApprovalDecisionType;
  agentId: string;
  delegationId: string;
}

export const EMPTY_HISTORY_FILTERS: ApprovalHistoryFilterValues = {
  from: "",
  to: "",
  decision: "",
  agentId: "",
  delegationId: "",
};

export function hasAnyHistoryFilter(
  values: ApprovalHistoryFilterValues
): boolean {
  return (
    values.from !== "" ||
    values.to !== "" ||
    values.decision !== "" ||
    values.agentId !== "" ||
    values.delegationId !== ""
  );
}

export type ApprovalHistoryDatePreset = "today" | "7d" | "30d" | "all";

export const APPROVAL_HISTORY_DATE_PRESETS: ReadonlyArray<{
  id: ApprovalHistoryDatePreset;
  label: string;
  title: string;
}> = [
  { id: "today", label: "Today", title: "Decided today" },
  { id: "7d", label: "7d", title: "Last 7 days" },
  { id: "30d", label: "30d", title: "Last 30 days" },
  { id: "all", label: "All", title: "All dates" },
];

function formatLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Inclusive date range for a quick preset. Boundaries are local calendar days
 * to match how the history page parses `from`/`to` (`YYYY-MM-DDT00:00:00`
 * and `T23:59:59.999`), and `7d`/`30d` include today as one of the days.
 */
export function dateRangeForPreset(
  preset: ApprovalHistoryDatePreset,
  now: Date = new Date()
): Pick<ApprovalHistoryFilterValues, "from" | "to"> {
  if (preset === "all") return { from: "", to: "" };
  const daysBack = preset === "today" ? 0 : preset === "7d" ? 6 : 29;
  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - daysBack
  );
  return {
    from: formatLocalIsoDate(start),
    to: formatLocalIsoDate(now),
  };
}

/** The preset matching the current date inputs, or null for a custom range. */
export function activeDatePreset(
  values: Pick<ApprovalHistoryFilterValues, "from" | "to">,
  now: Date = new Date()
): ApprovalHistoryDatePreset | null {
  for (const preset of APPROVAL_HISTORY_DATE_PRESETS) {
    const range = dateRangeForPreset(preset.id, now);
    if (values.from === range.from && values.to === range.to) return preset.id;
  }
  return null;
}

export interface ApprovalHistoryFiltersProps {
  values: ApprovalHistoryFilterValues;
  agentOptions: string[];
  delegationOptions: string[];
  onChange: (patch: Partial<ApprovalHistoryFilterValues>) => void;
  onReset: () => void;
}

/**
 * Filter bar for the approvals history view (#568): date range, decision
 * type, agent, delegation. Filters compose AND-style — the page applies them
 * together and keeps this state in the URL so a filtered view is shareable.
 * Quick date presets (#1457) fill both date bounds in one click via the same
 * `onChange` patch the page mirrors to `from`/`to` query params.
 */
export function ApprovalHistoryFilters({
  values,
  agentOptions,
  delegationOptions,
  onChange,
  onReset,
}: ApprovalHistoryFiltersProps) {
  const activePreset = activeDatePreset(values);

  return (
    <div className="order-filters">
      <div
        className="approval-date-presets"
        role="group"
        aria-label="Date range presets"
      >
        {APPROVAL_HISTORY_DATE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="approval-date-preset"
            aria-pressed={activePreset === preset.id}
            title={preset.title}
            onClick={() => onChange(dateRangeForPreset(preset.id))}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="order-filters-row">
        <label className="order-sort">
          <span className="order-sort-label">Decided from</span>
          <input
            type="date"
            value={values.from}
            max={values.to || undefined}
            onChange={(e) => onChange({ from: e.target.value })}
            aria-label="Decided on or after"
          />
        </label>
        <label className="order-sort">
          <span className="order-sort-label">Decided to</span>
          <input
            type="date"
            value={values.to}
            min={values.from || undefined}
            onChange={(e) => onChange({ to: e.target.value })}
            aria-label="Decided on or before"
          />
        </label>
        <label className="order-sort">
          <span className="order-sort-label">Decision</span>
          <select
            value={values.decision}
            onChange={(e) =>
              onChange({
                decision: e.target.value as ApprovalHistoryFilterValues["decision"],
              })
            }
            aria-label="Filter by decision"
          >
            <option value="">Any decision</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </label>
        <label className="order-sort">
          <span className="order-sort-label">Agent</span>
          <select
            value={values.agentId}
            onChange={(e) => onChange({ agentId: e.target.value })}
            aria-label="Filter by agent"
          >
            <option value="">Any agent</option>
            {agentOptions.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </label>
        <label className="order-sort">
          <span className="order-sort-label">Delegation</span>
          <select
            value={values.delegationId}
            onChange={(e) => onChange({ delegationId: e.target.value })}
            aria-label="Filter by delegation"
          >
            <option value="">Any delegation</option>
            {delegationOptions.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </label>
      </div>

      {hasAnyHistoryFilter(values) && (
        <div className="form-actions">
          <Button variant="ghost" onClick={onReset}>
            Clear filters
          </Button>
        </div>
      )}
    </div>
  );
}
