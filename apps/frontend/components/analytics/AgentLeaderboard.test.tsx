import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Delegation, Order } from "@delegolabs/types";
import { AgentLeaderboard } from "./AgentLeaderboard";

const push = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("../../hooks/useCurrency", () => ({
  useCurrency: () => ({ currencyId: "XLM", rate: null }),
}));

const delegations = [
  {
    id: "del-1",
    userId: "user-1",
    agentId: "agent-a",
    status: "active",
    policy: {
      maxPerTransaction: "100",
      maxTotal: "1000",
      allowedMerchants: [],
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
] as unknown as Delegation[];

const orders = [
  {
    id: "order-1",
    delegationId: "del-1",
    status: "settled",
    totalStroops: 100n,
  },
] as unknown as Order[];

describe("AgentLeaderboard keyboard access (#1322)", () => {
  beforeEach(() => {
    push.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes the agent name as a focusable button with the focus ring", () => {
    render(<AgentLeaderboard orders={orders} delegations={delegations} />);

    const button = screen.getByRole("button", { name: /agent-a/ });
    expect(button).toHaveClass("focus-visible-ring");
    button.focus();
    expect(button).toHaveFocus();
  });

  it("activates the row action with Enter exactly once", async () => {
    const user = userEvent.setup();
    render(<AgentLeaderboard orders={orders} delegations={delegations} />);

    const button = screen.getByRole("button", { name: /agent-a/ });
    button.focus();
    await user.keyboard("{Enter}");

    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith("/orders?search=agent-a");
  });

  it("activates the row action with Space exactly once", async () => {
    const user = userEvent.setup();
    render(<AgentLeaderboard orders={orders} delegations={delegations} />);

    const button = screen.getByRole("button", { name: /agent-a/ });
    button.focus();
    await user.keyboard(" ");

    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith("/orders?search=agent-a");
  });

  it("does not double-navigate when the agent button is clicked", async () => {
    const user = userEvent.setup();
    render(<AgentLeaderboard orders={orders} delegations={delegations} />);

    await user.click(screen.getByRole("button", { name: /agent-a/ }));

    expect(push).toHaveBeenCalledTimes(1);
  });

  it("keeps the whole row clickable for pointer users", async () => {
    const user = userEvent.setup();
    render(<AgentLeaderboard orders={orders} delegations={delegations} />);

    await user.click(screen.getAllByText("100.0%")[0]);

    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith("/orders?search=agent-a");
  });

  it("renders the mobile card as a keyboard-focusable link", () => {
    render(<AgentLeaderboard orders={orders} delegations={delegations} />);

    const link = screen.getByRole("link", { name: /agent-a/ });
    expect(link).toHaveAttribute("href", "/orders?search=agent-a");
    expect(link).toHaveClass("focus-visible-ring");
    link.focus();
    expect(link).toHaveFocus();
  });
});
