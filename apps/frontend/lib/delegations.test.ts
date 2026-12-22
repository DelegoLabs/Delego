import { describe, expect, it } from "vitest";
import {
  calculateSpendHeadroom,
  computeDelegationSpendSummary,
  formatPeriodRollover,
  isDelegationExpired,
} from "./delegations";
import type { Delegation, Order } from "@delegolabs/types";

describe("lib/delegations", () => {
  describe("calculateSpendHeadroom", () => {
    it("returns calm tone when spend is below 70%", () => {
      const res = calculateSpendHeadroom(50n, 100n);
      expect(res.pct).toBe(50);
      expect(res.tone).toBe("calm");
      expect(res.isNearLimit).toBe(false);
      expect(res.headroom).toBe(50n);
    });

    it("returns amber tone when spend is between 70% and 89%", () => {
      const res = calculateSpendHeadroom(750n, 1000n);
      expect(res.pct).toBe(75);
      expect(res.tone).toBe("amber");
      expect(res.isNearLimit).toBe(false);
      expect(res.headroom).toBe(250n);
    });

    it("returns critical tone when spend is 90% or above", () => {
      const res = calculateSpendHeadroom(95n, 100n);
      expect(res.pct).toBe(95);
      expect(res.tone).toBe("critical");
      expect(res.isNearLimit).toBe(true);
      expect(res.headroom).toBe(5n);
    });

    it("handles zero cap gracefully without dividing by zero", () => {
      const res = calculateSpendHeadroom(0n, 0n);
      expect(res.pct).toBe(0);
      expect(res.tone).toBe("calm");
    });
  });

  describe("formatPeriodRollover", () => {
    it("returns default message when no expiresAt date is provided", () => {
      expect(formatPeriodRollover(null)).toBe("Period resets monthly");
      expect(formatPeriodRollover(undefined)).toBe("Period resets monthly");
    });

    it("formats relative days, hours, and minutes until rollover", () => {
      const now = new Date("2026-08-25T12:00:00Z");

      const in2Days = new Date("2026-08-27T12:00:00Z");
      expect(formatPeriodRollover(in2Days, now)).toBe("Resets in 2d");

      const in5Hours = new Date("2026-08-25T17:00:00Z");
      expect(formatPeriodRollover(in5Hours, now)).toBe("Resets in 5h");

      const in30Mins = new Date("2026-08-25T12:30:00Z");
      expect(formatPeriodRollover(in30Mins, now)).toBe("Resets in 30m");

      const past = new Date("2026-08-24T12:00:00Z");
      expect(formatPeriodRollover(past, now)).toBe("Period ended");
    });
  });

  describe("computeDelegationSpendSummary", () => {
    const delegation: Delegation = {
      id: "del-1",
      userId: "u-1",
      agentId: "ag-1",
      status: "active",
      policy: {
        maxPerTransaction: 100n,
        maxTotal: 1000n,
        allowedMerchants: [],
      },
      createdAt: new Date("2026-01-01T00:00:00Z"),
      updatedAt: new Date("2026-01-01T00:00:00Z"),
    };

    const now = new Date("2026-01-11T00:00:00Z");

    function makeOrder(
      id: string,
      amount: bigint,
      status: Order["status"],
      createdAt: string,
      delegationId = "del-1"
    ): Order {
      return {
        id,
        delegationId,
        status,
        totalStroops: amount,
        createdAt,
      };
    }

    it("counts only spend-status orders for the matching delegation", () => {
      const orders = [
        makeOrder("o-1", 200n, "approved", "2026-01-05T00:00:00Z"),
        makeOrder("o-2", 300n, "completed", "2026-01-10T12:00:00Z"),
        makeOrder("o-3", 500n, "failed", "2026-01-10T12:00:00Z"),
        makeOrder("o-4", 500n, "settled", "2026-01-09T00:00:00Z", "del-2"),
      ];

      const summary = computeDelegationSpendSummary(delegation, orders, {
        now,
        dailyLimitStroops: 400n,
      });

      expect(summary.spent).toBe(500n);
      expect(summary.transactionCount).toBe(2);
      expect(summary.remainingTotal).toBe(500n);
      // o-2 is within the trailing 24h window; o-1 is older.
      expect(summary.dailySpent).toBe(300n);
      expect(summary.remainingDaily).toBe(100n);
    });

    it("projects exhaustion date from average burn rate", () => {
      const orders = [
        makeOrder("o-1", 200n, "settled", "2026-01-05T00:00:00Z"),
      ];

      const summary = computeDelegationSpendSummary(delegation, orders, {
        now,
      });

      // 200 spent over 10 days = 20/day. Remaining 800 => 40 days.
      expect(summary.burnRatePerDay).toBeCloseTo(20);
      expect(summary.projectedExhaustionDate?.toISOString().slice(0, 10)).toBe(
        "2026-02-20"
      );
    });

    it("reports limit reached when the cap is fully spent", () => {
      const orders = [
        makeOrder("o-1", 1000n, "settled", "2026-01-05T00:00:00Z"),
      ];

      const summary = computeDelegationSpendSummary(delegation, orders, {
        now,
      });

      expect(summary.remainingTotal).toBe(0n);
      expect(summary.projectedExhaustionDate?.getTime()).toBe(now.getTime());
    });

    it("returns no projection when there is no spend yet", () => {
      const summary = computeDelegationSpendSummary(delegation, [], { now });

      expect(summary.spent).toBe(0n);
      expect(summary.transactionCount).toBe(0);
      expect(summary.projectedExhaustionDate).toBeNull();
      expect(summary.burnRatePerDay).toBeNull();
    });
  });

  describe("isDelegationExpired", () => {
    const baseDelegation: Delegation = {
      id: "del-1",
      userId: "u-1",
      agentId: "ag-1",
      status: "active",
      policy: {
        maxPerTransaction: 100n,
        maxTotal: 500n,
        allowedMerchants: [],
      },
      createdAt: new Date("2026-01-01"),
      updatedAt: new Date("2026-01-01"),
    };

    it("returns true if status is expired", () => {
      expect(
        isDelegationExpired({ ...baseDelegation, status: "expired" })
      ).toBe(true);
    });

    it("returns true if expiresAt is in the past", () => {
      const pastDel: Delegation = {
        ...baseDelegation,
        policy: {
          ...baseDelegation.policy,
          expiresAt: "2026-01-01T00:00:00Z",
        },
      };
      expect(
        isDelegationExpired(pastDel, new Date("2026-08-25T00:00:00Z"))
      ).toBe(true);
    });

    it("returns false if expiresAt is in the future", () => {
      const futureDel: Delegation = {
        ...baseDelegation,
        policy: {
          ...baseDelegation.policy,
          expiresAt: "2026-12-31T00:00:00Z",
        },
      };
      expect(
        isDelegationExpired(futureDel, new Date("2026-08-25T00:00:00Z"))
      ).toBe(false);
    });
  });
});
