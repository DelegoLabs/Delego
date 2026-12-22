import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Delegation } from "@delegolabs/types";

const mockUseParams = vi.fn();
const mockUseRouter = vi.fn();
const mockUseSearchParams = vi.fn();
const mockUseDelegations = vi.fn();

vi.mock("next/navigation", () => ({
  useParams: () => mockUseParams(),
  useRouter: () => mockUseRouter(),
  useSearchParams: () => mockUseSearchParams(),
}));

vi.mock("../../../hooks/useDelegations", () => ({
  useDelegations: () => mockUseDelegations(),
}));

vi.mock("../../../hooks/useOrders", () => ({
  useOrders: () => ({ orders: [] }),
}));

vi.mock("../../../hooks/useEscrows", () => ({
  useEscrows: () => ({ escrows: [] }),
}));

vi.mock("../../../hooks/useCurrency", () => ({
  useCurrency: () => ({ currencyId: "XLM", rate: { xlmUsdRate: 0.1 } }),
}));

import DelegationDetailPage from "./page";

const DELEGATION: Delegation = {
  id: "del-1",
  userId: "user-1",
  agentId: "agent-1",
  status: "active",
  policy: {
    maxPerTransaction: 10_000_000n,
    maxTotal: 100_000_000n,
    allowedMerchants: [],
  },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("DelegationDetailPage Edit Limits integration", () => {
  const updateDelegation = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseParams.mockReturnValue({ id: "del-1" });
    mockUseRouter.mockReturnValue({ replace: vi.fn(), push: vi.fn() });
    mockUseSearchParams.mockReturnValue(new URLSearchParams());
    mockUseDelegations.mockReturnValue({
      delegations: [DELEGATION],
      loading: false,
      updateDelegation,
      revokeDelegation: vi.fn(),
    });
    updateDelegation.mockResolvedValue(DELEGATION);
  });

  it("opens the Edit Limits modal and persists the updated policy", async () => {
    render(<DelegationDetailPage />);

    fireEvent.click(screen.getByTestId("edit-limits-button"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.change(screen.getByTestId("edit-max-total"), {
      target: { value: "250" },
    });
    fireEvent.click(screen.getByTestId("save-edit-limits-btn"));

    await waitFor(() => {
      expect(updateDelegation).toHaveBeenCalledWith("del-1", {
        policy: expect.objectContaining({
          maxPerTransaction: "10000000",
          maxTotal: "2500000000",
          allowedMerchants: [],
        }),
      });
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
