import type { Delegation, Order } from "@delegolabs/types";

export interface AgentLeaderboardRow {
  agentId: string;
  tasks: number;
  approvedCount: number;
  totalSpent: bigint;
  avgSavings: bigint;
  activeDelegations: number;
  successRate: number;
}

function toBigInt(value: bigint | string | number): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return BigInt(Math.trunc(value));
  return BigInt(value);
}

function newAgentRow(agentId: string): Omit<AgentLeaderboardRow, "successRate"> {
  return {
    agentId,
    tasks: 0,
    approvedCount: 0,
    totalSpent: 0n,
    avgSavings: 0n,
    activeDelegations: 0,
  };
}

/** Builds the same per-agent aggregates shown in the analytics leaderboard. */
export function computeAgentLeaderboard(
  orders: Order[],
  delegations: Delegation[]
): AgentLeaderboardRow[] {
  const agentMap = new Map<string, Omit<AgentLeaderboardRow, "successRate">>();

  for (const delegation of delegations) {
    const row = agentMap.get(delegation.agentId) ?? newAgentRow(delegation.agentId);
    if (delegation.status === "active") row.activeDelegations += 1;
    agentMap.set(delegation.agentId, row);
  }

  const delegationAgentMap = new Map(
    delegations.map((delegation) => [delegation.id, delegation.agentId])
  );

  for (const order of orders) {
    const orderAgentId =
      (order as Order & { agentId?: string }).agentId ??
      delegationAgentMap.get(order.delegationId);
    if (!orderAgentId) continue;

    const row = agentMap.get(orderAgentId) ?? newAgentRow(orderAgentId);
    row.tasks += 1;
    if (
      order.status === "approved" ||
      order.status === "fulfilled" ||
      order.status === "settled" ||
      order.status === "escrowed"
    ) {
      row.approvedCount += 1;
      row.totalSpent += toBigInt(order.totalStroops);
    }
    agentMap.set(orderAgentId, row);
  }

  return Array.from(agentMap.values()).map((row) => ({
    ...row,
    successRate: row.tasks > 0 ? row.approvedCount / row.tasks : 0,
  }));
}
