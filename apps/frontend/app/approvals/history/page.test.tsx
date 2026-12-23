import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ApprovalHistoryPage from "./page";

const mockPush = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/approvals/history",
  useSearchParams: () => mockSearchParams,
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("../../../hooks/useOrders", () => ({
  useOrders: () => ({ orders: [], loading: false, error: null }),
}));

vi.mock("../../../hooks/useDelegations", () => ({
  useDelegations: () => ({ delegations: [] }),
}));

describe("ApprovalHistoryPage date presets", () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockSearchParams = new URLSearchParams();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 15, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("writes both from and to query params in a single navigation", () => {
    render(<ApprovalHistoryPage />);

    fireEvent.click(screen.getByRole("button", { name: "7d" }));

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(
      "/approvals/history?from=2026-03-09&to=2026-03-15",
      { scroll: false }
    );
  });

  it("preserves unrelated filters and replaces existing dates", () => {
    mockSearchParams = new URLSearchParams(
      "from=2026-01-01&to=2026-01-31&decision=approved&agent=agent-1"
    );
    render(<ApprovalHistoryPage />);

    fireEvent.click(screen.getByRole("button", { name: "Today" }));

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(
      "/approvals/history?from=2026-03-15&to=2026-03-15&decision=approved&agent=agent-1",
      { scroll: false }
    );
  });

  it("drops from and to from the URL when All is selected", () => {
    mockSearchParams = new URLSearchParams(
      "from=2026-03-09&to=2026-03-15&decision=rejected"
    );
    render(<ApprovalHistoryPage />);

    fireEvent.click(screen.getByRole("button", { name: "All" }));

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(
      "/approvals/history?decision=rejected",
      { scroll: false }
    );
  });

  it("clears every active filter in one navigation", () => {
    mockSearchParams = new URLSearchParams(
      "from=2026-03-09&to=2026-03-15&decision=approved&agent=agent-1&delegation=del-1"
    );
    render(<ApprovalHistoryPage />);

    fireEvent.click(screen.getByRole("button", { name: /clear filters/i }));

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith("/approvals/history", {
      scroll: false,
    });
  });
});
