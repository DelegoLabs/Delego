import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  ApprovalHistoryFilters,
  EMPTY_HISTORY_FILTERS,
  dateRangeForPreset,
  hasAnyHistoryFilter,
} from "./ApprovalHistoryFilters";

function renderFilters(
  overrides: Partial<React.ComponentProps<typeof ApprovalHistoryFilters>> = {}
) {
  const onChange = vi.fn();
  const onReset = vi.fn();
  render(
    <ApprovalHistoryFilters
      values={EMPTY_HISTORY_FILTERS}
      agentOptions={["agent-1", "agent-2"]}
      delegationOptions={["del-1"]}
      onChange={onChange}
      onReset={onReset}
      {...overrides}
    />
  );
  return { onChange, onReset };
}

describe("ApprovalHistoryFilters", () => {
  it("emits a patch for each control", () => {
    const { onChange } = renderFilters();

    fireEvent.change(screen.getByLabelText("Decided on or after"), {
      target: { value: "2026-02-01" },
    });
    expect(onChange).toHaveBeenCalledWith({ from: "2026-02-01" });

    fireEvent.change(screen.getByLabelText("Filter by decision"), {
      target: { value: "rejected" },
    });
    expect(onChange).toHaveBeenCalledWith({ decision: "rejected" });

    fireEvent.change(screen.getByLabelText("Filter by agent"), {
      target: { value: "agent-2" },
    });
    expect(onChange).toHaveBeenCalledWith({ agentId: "agent-2" });
  });

  it("hides the clear button until a filter is active", () => {
    const { rerender } = render(
      <ApprovalHistoryFilters
        values={EMPTY_HISTORY_FILTERS}
        agentOptions={[]}
        delegationOptions={[]}
        onChange={vi.fn()}
        onReset={vi.fn()}
      />
    );
    expect(
      screen.queryByRole("button", { name: /clear filters/i })
    ).not.toBeInTheDocument();

    rerender(
      <ApprovalHistoryFilters
        values={{ ...EMPTY_HISTORY_FILTERS, decision: "approved" }}
        agentOptions={[]}
        delegationOptions={[]}
        onChange={vi.fn()}
        onReset={vi.fn()}
      />
    );
    expect(
      screen.getByRole("button", { name: /clear filters/i })
    ).toBeInTheDocument();
  });

  it("hasAnyHistoryFilter reflects whether any field is set", () => {
    expect(hasAnyHistoryFilter(EMPTY_HISTORY_FILTERS)).toBe(false);
    expect(
      hasAnyHistoryFilter({ ...EMPTY_HISTORY_FILTERS, agentId: "agent-1" })
    ).toBe(true);
  });

  describe("date-range presets", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 2, 15, 12, 0, 0));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("fills both date bounds in one patch for each preset", () => {
      const { onChange } = renderFilters();

      fireEvent.click(screen.getByRole("button", { name: "Today" }));
      expect(onChange).toHaveBeenLastCalledWith({
        from: "2026-03-15",
        to: "2026-03-15",
      });

      fireEvent.click(screen.getByRole("button", { name: "7d" }));
      expect(onChange).toHaveBeenLastCalledWith({
        from: "2026-03-09",
        to: "2026-03-15",
      });

      fireEvent.click(screen.getByRole("button", { name: "30d" }));
      expect(onChange).toHaveBeenLastCalledWith({
        from: "2026-02-14",
        to: "2026-03-15",
      });

      fireEvent.click(screen.getByRole("button", { name: "All" }));
      expect(onChange).toHaveBeenLastCalledWith({ from: "", to: "" });
    });

    it("marks the preset matching the current dates as pressed", () => {
      const props = {
        agentOptions: [],
        delegationOptions: [],
        onChange: vi.fn(),
        onReset: vi.fn(),
      };
      const { rerender } = render(
        <ApprovalHistoryFilters
          {...props}
          values={{
            ...EMPTY_HISTORY_FILTERS,
            from: "2026-03-09",
            to: "2026-03-15",
          }}
        />
      );

      expect(screen.getByRole("button", { name: "7d" })).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      expect(screen.getByRole("button", { name: "30d" })).toHaveAttribute(
        "aria-pressed",
        "false"
      );

      rerender(
        <ApprovalHistoryFilters {...props} values={EMPTY_HISTORY_FILTERS} />
      );
      expect(screen.getByRole("button", { name: "All" })).toHaveAttribute(
        "aria-pressed",
        "true"
      );

      rerender(
        <ApprovalHistoryFilters
          {...props}
          values={{
            ...EMPTY_HISTORY_FILTERS,
            from: "2026-01-01",
            to: "2026-01-31",
          }}
        />
      );
      for (const label of ["Today", "7d", "30d", "All"]) {
        expect(screen.getByRole("button", { name: label })).toHaveAttribute(
          "aria-pressed",
          "false"
        );
      }
    });

    it("handles month and year boundaries without UTC drift", () => {
      expect(dateRangeForPreset("7d", new Date(2026, 0, 3, 23, 30))).toEqual({
        from: "2025-12-28",
        to: "2026-01-03",
      });
      expect(dateRangeForPreset("30d", new Date(2024, 2, 1, 0, 30))).toEqual({
        from: "2024-02-01",
        to: "2024-03-01",
      });
    });
  });
});
