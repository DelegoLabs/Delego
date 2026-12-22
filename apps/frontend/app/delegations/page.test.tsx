import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Delegation } from "@delegolabs/types";
import DelegationsPage from "./page";

const mockUseDelegations = vi.fn();
vi.mock("../../hooks/useDelegations", () => ({
  useDelegations: () => mockUseDelegations(),
}));

const mockDelegationList = vi.fn();
const mockDelegationWizard = vi.fn();
vi.mock("../../components/delegations/public", () => ({
  DelegationList: (props: {
    delegations: Delegation[];
    loading: boolean;
    pendingIds: Set<string>;
  }) => {
    mockDelegationList(props);
    return <div data-testid="delegation-list" />;
  },
  DelegationWizard: (props: {
    onSubmit: (input: unknown) => Promise<void>;
    onCancel: () => void;
  }) => {
    mockDelegationWizard(props);
    return (
      <div data-testid="delegation-wizard">
        <button
          type="button"
          onClick={() =>
            void props.onSubmit({
              agentId: "agent-1",
              walletId: "wallet-1",
              label: "Groceries",
            })
          }
        >
          Submit delegation
        </button>
        <button type="button" onClick={props.onCancel}>
          Cancel wizard
        </button>
      </div>
    );
  },
}));

function makeDelegation(
  id: string,
  status: Delegation["status"] = "active"
): Delegation {
  return {
    id,
    userId: "user-1",
    agentId: `agent-${id}`,
    status,
    policy: {
      maxPerTransaction: 10_000_000n,
      maxTotal: 100_000_000n,
      allowedMerchants: [],
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function mockDelegations(overrides: Record<string, unknown> = {}) {
  mockUseDelegations.mockReturnValue({
    delegations: [makeDelegation("del-1"), makeDelegation("del-2")],
    loading: false,
    error: null,
    pendingIds: new Set<string>(),
    createDelegation: vi.fn(),
    updateDelegation: vi.fn(),
    revokeDelegation: vi.fn().mockResolvedValue(true),
    ...overrides,
  });
}

describe("DelegationsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDelegations();
  });

  it("renders the live delegations from useDelegations", () => {
    const delegations = [makeDelegation("del-1"), makeDelegation("del-2")];
    mockDelegations({ delegations });

    render(<DelegationsPage />);

    expect(screen.getByRole("heading", { name: "Delegations" })).toBeInTheDocument();
    expect(screen.getByTestId("delegation-list")).toBeInTheDocument();
    expect(mockDelegationList).toHaveBeenCalledWith(
      expect.objectContaining({
        delegations,
        loading: false,
        pendingIds: expect.any(Set),
      })
    );
  });

  it("passes the loading state through to the delegation list", () => {
    mockDelegations({ delegations: [], loading: true });

    render(<DelegationsPage />);

    expect(mockDelegationList).toHaveBeenCalledWith(
      expect.objectContaining({ delegations: [], loading: true })
    );
  });

  it("renders the empty state through the delegation list", () => {
    mockDelegations({ delegations: [] });

    render(<DelegationsPage />);

    expect(mockDelegationList).toHaveBeenCalledWith(
      expect.objectContaining({ delegations: [], loading: false })
    );
  });

  it("shows an alert when the delegations request fails", () => {
    mockDelegations({ error: "Failed to fetch delegations" });

    render(<DelegationsPage />);

    expect(
      screen.getByText("Failed to fetch delegations")
    ).toBeInTheDocument();
  });

  it("opens and closes the delegation wizard", async () => {
    const user = userEvent.setup();
    render(<DelegationsPage />);

    await user.click(screen.getByRole("button", { name: "New delegation" }));
    expect(screen.getByTestId("delegation-wizard")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancel wizard" }));
    expect(screen.queryByTestId("delegation-wizard")).not.toBeInTheDocument();
  });

  it("creates a delegation through the live hook and closes the wizard", async () => {
    const user = userEvent.setup();
    const createDelegation = vi.fn().mockResolvedValue(makeDelegation("del-3"));
    mockDelegations({ createDelegation });

    render(<DelegationsPage />);
    await user.click(screen.getByRole("button", { name: "New delegation" }));
    await user.click(screen.getByRole("button", { name: "Submit delegation" }));

    await waitFor(() =>
      expect(createDelegation).toHaveBeenCalledWith(
        expect.objectContaining({ agentId: "agent-1", walletId: "wallet-1" })
      )
    );
    expect(screen.queryByTestId("delegation-wizard")).not.toBeInTheDocument();
  });

  it("renders the shared kill-switch modal with the active delegation count", () => {
    mockDelegations({
      delegations: [
        makeDelegation("del-1"),
        makeDelegation("del-2", "paused"),
      ],
    });

    render(<DelegationsPage />);

    expect(
      screen.getByText(/1 active delegation will be revoked/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Revoke All Permissions" })
    ).toBeEnabled();
  });

  it("closes the shared kill-switch dialog with Cancel", async () => {
    const user = userEvent.setup();
    render(<DelegationsPage />);

    await user.click(
      screen.getByRole("button", { name: "Revoke All Permissions" })
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("revokes only active delegations when the kill-switch is confirmed", async () => {
    const user = userEvent.setup();
    const revokeDelegation = vi.fn().mockResolvedValue(true);
    mockDelegations({
      delegations: [
        makeDelegation("del-1"),
        makeDelegation("del-2", "paused"),
        makeDelegation("del-3"),
      ],
      revokeDelegation,
    });

    render(<DelegationsPage />);
    await user.click(
      screen.getByRole("button", { name: "Revoke All Permissions" })
    );
    await user.type(
      screen.getByLabelText(/type revoke to confirm/i),
      "REVOKE"
    );
    await user.click(screen.getByRole("button", { name: "Revoke All" }));

    await waitFor(() => expect(revokeDelegation).toHaveBeenCalledTimes(2));
    expect(revokeDelegation).toHaveBeenCalledWith("del-1");
    expect(revokeDelegation).toHaveBeenCalledWith("del-3");
  });
});
