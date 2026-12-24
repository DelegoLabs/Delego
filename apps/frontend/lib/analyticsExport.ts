import type { Delegation, Order } from "@delegolabs/types";
import { toCsv } from "./csv";
import { computeAgentLeaderboard } from "./agentLeaderboard";
import type { AnalyticsRange } from "./analytics";
import {
  computeSpendingByCategory,
  SPENDING_CATEGORY_RANGE_LABELS,
  type SpendingCategoryRange,
} from "./spendingByCategory";

const RANGE_DAYS: Record<AnalyticsRange, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

export interface AnalyticsExportData {
  filters: {
    agentLeaderboardRange: AnalyticsRange;
    spendingCategoryRange: {
      value: SpendingCategoryRange;
      label: string;
    };
  };
  spendingByCategory: ReturnType<typeof computeSpendingByCategory>;
  agentLeaderboard: ReturnType<typeof computeAgentLeaderboard>;
}

export function buildAnalyticsExportData(
  orders: Order[],
  delegations: Delegation[],
  range: AnalyticsRange,
  spendingCategoryRange: SpendingCategoryRange,
  now: Date = new Date()
): AnalyticsExportData {
  const rangeStart = new Date(now);
  rangeStart.setHours(0, 0, 0, 0);
  rangeStart.setDate(rangeStart.getDate() - (RANGE_DAYS[range] - 1));

  const rangeOrders = orders.filter((order) => {
    const createdAt = new Date(order.createdAt);
    return createdAt >= rangeStart && createdAt <= now;
  });

  return {
    filters: {
      agentLeaderboardRange: range,
      spendingCategoryRange: {
        value: spendingCategoryRange,
        label: SPENDING_CATEGORY_RANGE_LABELS[spendingCategoryRange],
      },
    },
    spendingByCategory: computeSpendingByCategory(
      orders,
      delegations,
      spendingCategoryRange,
      { now }
    ),
    agentLeaderboard: computeAgentLeaderboard(rangeOrders, delegations),
  };
}

export function analyticsExportToCsv(data: AnalyticsExportData): string {
  const header = [
    "dataset",
    "date_range",
    "category",
    "agent_id",
    "total_spent_stroops",
    "percentage_of_total",
    "autonomous_spend_stroops",
    "manual_spend_stroops",
    "tasks",
    "success_rate",
    "average_savings_stroops",
    "active_delegations",
  ];

  const categoryRows = data.spendingByCategory.map((category) => [
    "spending_by_category",
    data.filters.spendingCategoryRange.label,
    category.category,
    "",
    category.totalSpentStroops,
    String(category.percentageOfTotal),
    category.autonomousSpendStroops,
    category.manualSpendStroops,
    "",
    "",
    "",
    "",
  ]);
  const agentRows = data.agentLeaderboard.map((agent) => [
    "agent_leaderboard",
    data.filters.agentLeaderboardRange,
    "",
    agent.agentId,
    agent.totalSpent.toString(),
    "",
    "",
    "",
    String(agent.tasks),
    String(agent.successRate),
    agent.avgSavings.toString(),
    String(agent.activeDelegations),
  ]);

  return toCsv(header, [...categoryRows, ...agentRows]);
}

export function analyticsExportToJson(data: AnalyticsExportData): string {
  return JSON.stringify(
    data,
    (_, value: unknown) =>
      typeof value === "bigint" ? value.toString() : value,
    2
  );
}
