import { describe, expect, it } from "vitest";
import type { Delegation, Order } from "@delegolabs/types";
import {
  analyticsExportToCsv,
  analyticsExportToJson,
  buildAnalyticsExportData,
} from "./analyticsExport";

const now = new Date("2026-06-15T12:00:00.000Z");

function makeOrder(
  id: string,
  createdAt: string,
  totalStroops: bigint,
  category: string
): Order {
  return {
    id,
    delegationId: "delegation-1",
    status: "settled",
    totalStroops,
    category,
    createdAt,
  };
}

const delegations: Delegation[] = [
  {
    id: "delegation-1",
    userId: "user-1",
    agentId: "agent-1",
    status: "active",
    policy: { maxPerTransaction: 0n, maxTotal: 0n, allowedMerchants: [] },
    createdAt: now,
    updatedAt: now,
  },
];

describe("analytics export", () => {
  it("uses the active range for leaderboard metrics and category period for spend", () => {
    const orders = [
      makeOrder("recent", "2026-06-14T10:00:00.000Z", 20_000_000n, "Recent"),
      makeOrder("older", "2026-06-03T10:00:00.000Z", 30_000_000n, "Older"),
    ];

    const data = buildAnalyticsExportData(
      orders,
      delegations,
      "7d",
      "current_month",
      now
    );

    expect(data.agentLeaderboard).toEqual([
      expect.objectContaining({
        agentId: "agent-1",
        tasks: 1,
        totalSpent: 20_000_000n,
      }),
    ]);
    expect(
      data.spendingByCategory.map((category) => category.category)
    ).toEqual(["Older", "Recent"]);
    expect(data.filters).toEqual({
      agentLeaderboardRange: "7d",
      spendingCategoryRange: {
        value: "current_month",
        label: "Current Month",
      },
    });
  });

  it("writes category and leaderboard rows to the same CSV export", () => {
    const data = buildAnalyticsExportData(
      [
        makeOrder(
          "recent",
          "2026-06-14T10:00:00.000Z",
          20_000_000n,
          "Hardware"
        ),
      ],
      delegations,
      "30d",
      "current_month",
      now
    );

    const csv = analyticsExportToCsv(data);
    expect(csv).toContain("spending_by_category,Current Month,Hardware");
    expect(csv).toContain("agent_leaderboard,30d,,agent-1");
  });

  it("serializes bigint metrics as JSON strings", () => {
    const data = buildAnalyticsExportData(
      [
        makeOrder(
          "recent",
          "2026-06-14T10:00:00.000Z",
          20_000_000n,
          "Hardware"
        ),
      ],
      delegations,
      "30d",
      "current_month",
      now
    );

    const json = JSON.parse(analyticsExportToJson(data));
    expect(json.agentLeaderboard[0].totalSpent).toBe("20000000");
    expect(json.spendingByCategory[0].totalSpentStroops).toBe("20000000");
  });
});
