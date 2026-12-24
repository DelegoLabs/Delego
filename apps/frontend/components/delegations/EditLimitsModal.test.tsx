import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Delegation } from "@delegolabs/types";
import { EditLimitsModal } from "./EditLimitsModal";

const DELEGATION: Delegation = {
  id: "del_1",
  userId: "user_1",
  agentId: "agent-123",
  status: "active",
  policy: {
    maxPerTransaction: 10_000_000n,
    maxTotal: 100_000_000n,
    allowedMerchants: ["merchant-1"],
    expiresAt: "2027-01-01T00:00:00.000Z",
  },
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

describe("EditLimitsModal", () => {
  it("does not render when closed", () => {
    render(
      <EditLimitsModal
        isOpen={false}
        delegation={DELEGATION}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("prefills current policy values and saves validated updates", async () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    render(
      <EditLimitsModal
        isOpen={true}
        delegation={DELEGATION}
        onSave={onSave}
        onCancel={onCancel}
      />
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByTestId("edit-max-per-transaction")).toHaveValue("1");
    expect(screen.getByTestId("edit-max-total")).toHaveValue("10");
    expect(screen.getByTestId("edit-expires-at")).toHaveValue("2027-01-01");
    expect(screen.getByTestId("edit-merchants")).toHaveValue("merchant-1");

    fireEvent.change(screen.getByTestId("edit-max-per-transaction"), {
      target: { value: "2.5" },
    });
    fireEvent.change(screen.getByTestId("edit-max-total"), {
      target: { value: "50" },
    });
    fireEvent.change(screen.getByTestId("edit-expires-at"), {
      target: { value: "2028-03-01" },
    });
    fireEvent.click(screen.getByTestId("save-edit-limits-btn"));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith({
        maxPerTransaction: "25000000",
        maxTotal: "500000000",
        allowedMerchants: ["merchant-1"],
        expiresAt: "2028-03-01T00:00:00.000Z",
      });
    });

    fireEvent.click(screen.getByTestId("cancel-edit-limits-btn"));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("blocks submission and shows errors for invalid limits", async () => {
    const onSave = vi.fn();
    render(
      <EditLimitsModal
        isOpen={true}
        delegation={DELEGATION}
        onSave={onSave}
        onCancel={vi.fn()}
      />
    );

    fireEvent.change(screen.getByTestId("edit-max-per-transaction"), {
      target: { value: "100" },
    });
    fireEvent.change(screen.getByTestId("edit-max-total"), {
      target: { value: "50" },
    });
    fireEvent.click(screen.getByTestId("save-edit-limits-btn"));

    expect(await screen.findByText(/max total cannot be less/i)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });
});
