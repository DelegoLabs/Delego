import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { PendingApprovalQueue, shortenAddress } from "./PendingApprovalQueue";
import type { PendingApprovalItem } from "../../lib/pendingApprovals";
import type { UseOsNotificationsResult } from "../../hooks/useOsNotifications";

vi.mock("../../hooks/useCurrency", () => ({
  useCurrency: () => ({ currencyId: "XLM", rate: null }),
}));

const mockUseOsNotifications = vi.fn<() => UseOsNotificationsResult>();

vi.mock("../../hooks/useOsNotifications", () => ({
  useOsNotifications: () => mockUseOsNotifications(),
}));

function defaultOsNotifications(
  overrides: Partial<UseOsNotificationsResult> = {}
): UseOsNotificationsResult {
  return {
    supported: true,
    permission: "default",
    enabled: false,
    setEnabled: vi.fn(),
    requestPermission: vi.fn().mockResolvedValue("granted"),
    notify: vi.fn().mockReturnValue(false),
    ...overrides,
  };
}

const NOW = new Date("2026-09-24T12:00:00Z");
const SIGNER = "GSIGNER00000000000000000000000001";
const REQUESTER = "GREQUESTER00000000000000000000001";

function item(overrides: Partial<PendingApprovalItem> = {}): PendingApprovalItem {
  return {
    orderId: "ord_1",
    requestedBy: REQUESTER,
    amountStroops: 5_000n * 10_000_000n,
    recipient: "GRECIPIENT0000000000000000000000001",
    expiresAt: new Date("2026-09-24T18:00:00Z"),
    ...overrides,
  };
}

function renderQueue(props: Partial<React.ComponentProps<typeof PendingApprovalQueue>> = {}) {
  return render(
    <PendingApprovalQueue
      items={[item()]}
      signerAddress={SIGNER}
      onSign={vi.fn()}
      now={NOW}
      {...props}
    />
  );
}

describe("shortenAddress", () => {
  it("leaves short addresses intact and truncates long ones", () => {
    expect(shortenAddress("GSHORT")).toBe("GSHORT");
    expect(shortenAddress(SIGNER)).toBe("GSIGN…0001");
  });
});

describe("PendingApprovalQueue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseOsNotifications.mockReturnValue(defaultOsNotifications());
  });

  it("lists each pending transaction with its amount, recipient and countdown", () => {
    renderQueue({
      items: [
        item(),
        item({ orderId: "ord_2", amountStroops: 12_500n * 10_000_000n }),
      ],
    });

    expect(screen.getByTestId("pending-approval-ord_1")).toHaveTextContent("ord_1");
    expect(screen.getByTestId("pending-approval-ord_1")).toHaveTextContent(
      "Expires in 6h"
    );
    expect(screen.getByTestId("pending-approval-ord_1")).toHaveTextContent(
      "GRECI…0001"
    );
    expect(screen.getByTestId("pending-approval-ord_2")).toHaveTextContent(
      "Expires in 6h"
    );
  });

  it("orders the queue most urgent first", () => {
    renderQueue({
      items: [
        item({ orderId: "later", expiresAt: new Date("2026-09-25T12:00:00Z") }),
        item({ orderId: "sooner", expiresAt: new Date("2026-09-24T13:00:00Z") }),
      ],
    });

    const rendered = screen
      .getAllByTestId(/^pending-approval-/)
      .map((el) => el.getAttribute("data-testid"));
    expect(rendered).toEqual([
      "pending-approval-sooner",
      "pending-approval-later",
    ]);
  });

  it("signs in one click", async () => {
    const onSign = vi.fn().mockResolvedValue(undefined);
    renderQueue({ onSign });

    fireEvent.click(screen.getByRole("button", { name: "Approve & sign" }));

    await waitFor(() => expect(onSign).toHaveBeenCalledWith("ord_1"));
  });

  it("blocks and explains when no wallet is connected", () => {
    renderQueue({ signerAddress: null });

    expect(screen.getByRole("button", { name: "Approve & sign" })).toBeDisabled();
    expect(screen.getByText(/Connect your wallet to sign/)).toBeInTheDocument();
  });

  it("blocks the requester from countersigning their own request", () => {
    renderQueue({ signerAddress: REQUESTER });

    expect(screen.getByRole("button", { name: "Approve & sign" })).toBeDisabled();
    expect(screen.getByText(/You raised this request/)).toBeInTheDocument();
    // The row stays visible — a colleague still has to sign it.
    expect(screen.getByTestId("pending-approval-ord_1")).toBeInTheDocument();
  });

  it("blocks expired rows and shows them as expired", () => {
    renderQueue({ items: [item({ expiresAt: new Date("2026-09-24T11:00:00Z") })] });

    expect(screen.getByRole("button", { name: "Approve & sign" })).toBeDisabled();
    expect(screen.getByText("Expired")).toBeInTheDocument();
    expect(screen.getByText(/can no longer be signed/)).toBeInTheDocument();
  });

  it("flags an expiring row as urgent", () => {
    renderQueue({ items: [item({ expiresAt: new Date("2026-09-24T12:30:00Z") })] });

    expect(screen.getByTestId("pending-approval-ord_1").className).toContain(
      "pending-approvals-item-critical"
    );
  });

  it("disables the row while its signature is in flight", () => {
    renderQueue({ signingIds: new Set(["ord_1"]) });

    expect(screen.getByRole("button", { name: "Signing…" })).toBeDisabled();
  });

  it("surfaces a per-row error when signing throws", async () => {
    const onSign = vi.fn().mockRejectedValue(new Error("Signer is not authorized"));
    renderQueue({ onSign });

    fireEvent.click(screen.getByRole("button", { name: "Approve & sign" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Signer is not authorized"
    );
  });

  it("shows a friendly empty state and a skeleton while loading", () => {
    const { rerender } = renderQueue({ items: [] });
    expect(screen.getByTestId("pending-approvals-empty")).toBeInTheDocument();

    rerender(
      <PendingApprovalQueue
        items={[]}
        signerAddress={SIGNER}
        onSign={vi.fn()}
        now={NOW}
        loading
      />
    );
    expect(screen.getByTestId("pending-approvals-loading")).toBeInTheDocument();
  });

  it("reports a load failure with a retry affordance", () => {
    const onRetry = vi.fn();
    renderQueue({ items: [], error: "Network unreachable", onRetry });

    expect(screen.getByRole("alert")).toHaveTextContent("Network unreachable");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalled();
  });

  it("filters to urgent and expiring-soon approvals when the filter chip is active", () => {
    renderQueue({
      items: [
        item({ orderId: "expired_ord", expiresAt: new Date("2026-09-24T11:00:00Z") }),
        item({ orderId: "critical_ord", expiresAt: new Date("2026-09-24T12:30:00Z") }),
        item({ orderId: "warning_ord", expiresAt: new Date("2026-09-24T18:00:00Z") }),
        item({ orderId: "normal_ord", expiresAt: new Date("2026-09-27T12:00:00Z") }),
      ],
    });

    const chip = screen.getByTestId("pending-approvals-urgent-filter");
    expect(chip).toHaveAttribute("aria-pressed", "false");
    expect(chip).toHaveTextContent("Urgent / Expiring soon");
    expect(chip).toHaveTextContent("2");

    fireEvent.click(chip);
    expect(chip).toHaveAttribute("aria-pressed", "true");

    const rendered = screen
      .getAllByTestId(/^pending-approval-/)
      .map((el) => el.getAttribute("data-testid"));
    expect(rendered).toEqual([
      "pending-approval-critical_ord",
      "pending-approval-warning_ord",
    ]);

    fireEvent.click(chip);
    expect(chip).toHaveAttribute("aria-pressed", "false");
    expect(screen.getAllByTestId(/^pending-approval-/)).toHaveLength(4);
  });

  it("shows a filtered empty state when no approvals are urgent and allows resetting", () => {
    renderQueue({
      items: [
        item({ orderId: "normal_ord", expiresAt: new Date("2026-09-27T12:00:00Z") }),
      ],
    });

    fireEvent.click(screen.getByTestId("pending-approvals-urgent-filter"));
    expect(screen.getByTestId("pending-approvals-urgent-empty")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(screen.getByTestId("pending-approval-normal_ord")).toBeInTheDocument();
  });

  it("requests permission and enables OS notifications when toggled on from default", async () => {
    const setEnabled = vi.fn();
    const requestPermission = vi.fn().mockResolvedValue("granted");
    mockUseOsNotifications.mockReturnValue(
      defaultOsNotifications({
        permission: "default",
        enabled: false,
        setEnabled,
        requestPermission,
      })
    );

    renderQueue();
    const checkbox = screen.getByRole("checkbox", { name: /OS notifications/i });
    expect(checkbox).not.toBeChecked();

    fireEvent.click(checkbox);

    await waitFor(() => {
      expect(requestPermission).toHaveBeenCalledTimes(1);
      expect(setEnabled).toHaveBeenCalledWith(true);
    });
  });

  it("toggles OS notifications off without requesting permission when already granted", () => {
    const setEnabled = vi.fn();
    const requestPermission = vi.fn();
    mockUseOsNotifications.mockReturnValue(
      defaultOsNotifications({
        permission: "granted",
        enabled: true,
        setEnabled,
        requestPermission,
      })
    );

    renderQueue();
    const checkbox = screen.getByRole("checkbox", { name: /OS notifications/i });
    expect(checkbox).toBeChecked();

    fireEvent.click(checkbox);

    expect(setEnabled).toHaveBeenCalledWith(false);
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("disables the OS notifications toggle when permission is denied and hides it when unsupported", () => {
    mockUseOsNotifications.mockReturnValue(
      defaultOsNotifications({ permission: "denied", enabled: false })
    );

    const { rerender } = renderQueue();
    const checkbox = screen.getByRole("checkbox", { name: /OS notifications/i });
    expect(checkbox).toBeDisabled();
    expect(screen.getByTestId("pending-approvals-os-notify-toggle")).toHaveTextContent(
      /blocked in browser/i
    );

    mockUseOsNotifications.mockReturnValue(
      defaultOsNotifications({ supported: false, permission: "unsupported" })
    );
    rerender(
      <PendingApprovalQueue
        items={[item()]}
        signerAddress={SIGNER}
        onSign={vi.fn()}
        now={NOW}
      />
    );
    expect(
      screen.queryByTestId("pending-approvals-os-notify-toggle")
    ).not.toBeInTheDocument();
  });
});

describe("PendingApprovalQueue bulk signing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseOsNotifications.mockReturnValue(defaultOsNotifications());
  });

  it("shows a bulk action bar with the selected count and clears it", () => {
    renderQueue({
      items: [item({ orderId: "ord_1" }), item({ orderId: "ord_2" })],
    });

    expect(screen.queryByTestId("pending-approvals-bulk-bar")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: "Select ord_1" }));

    const bar = screen.getByTestId("pending-approvals-bulk-bar");
    expect(bar).toHaveTextContent("1 selected");
    expect(screen.getByRole("button", { name: "Sign selected (1)" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(screen.queryByTestId("pending-approvals-bulk-bar")).not.toBeInTheDocument();
  });

  it("only allows signable rows to be selected", () => {
    renderQueue({
      items: [
        item({ orderId: "signable" }),
        item({ orderId: "expired", expiresAt: new Date("2026-09-24T11:00:00Z") }),
        item({ orderId: "mine", requestedBy: SIGNER }),
      ],
    });

    expect(screen.getByRole("checkbox", { name: "Select signable" })).toBeEnabled();
    expect(screen.getByRole("checkbox", { name: "Select expired" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Select mine" })).toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox", { name: "Select expired" }));
    expect(screen.queryByTestId("pending-approvals-bulk-bar")).not.toBeInTheDocument();
  });

  it("selects and deselects every signable row at once", () => {
    renderQueue({
      items: [
        item({ orderId: "ord_1" }),
        item({ orderId: "ord_2" }),
        item({ orderId: "mine", requestedBy: SIGNER }),
      ],
    });

    const selectAll = screen.getByTestId("pending-approvals-select-all");
    expect(selectAll).not.toBeChecked();
    expect(screen.getByText("Select all (2)")).toBeInTheDocument();

    fireEvent.click(selectAll);

    expect(screen.getByRole("checkbox", { name: "Select ord_1" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Select ord_2" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Select mine" })).not.toBeChecked();
    expect(screen.getByText("Deselect all (2)")).toBeInTheDocument();

    fireEvent.click(selectAll);

    expect(screen.getByRole("checkbox", { name: "Select ord_1" })).not.toBeChecked();
    expect(screen.queryByTestId("pending-approvals-bulk-bar")).not.toBeInTheDocument();
  });

  it("disables select-all when no visible row is signable", () => {
    renderQueue({
      items: [item({ orderId: "mine", requestedBy: SIGNER })],
    });

    expect(screen.getByTestId("pending-approvals-select-all")).toBeDisabled();
  });

  it("signs selected rows one at a time and reports live progress", async () => {
    let resolveFirst!: () => void;
    const onSign = vi.fn((orderId: string) => {
      if (orderId === "ord_1") {
        return new Promise<void>((resolve) => {
          resolveFirst = resolve;
        });
      }
      return Promise.resolve();
    });

    renderQueue({
      items: [item({ orderId: "ord_1" }), item({ orderId: "ord_2" })],
      onSign,
    });

    fireEvent.click(screen.getByRole("checkbox", { name: "Select ord_1" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Select ord_2" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign selected (2)" }));

    await waitFor(() => expect(onSign).toHaveBeenCalledTimes(1));
    expect(onSign).toHaveBeenNthCalledWith(1, "ord_1", { silent: true });
    expect(screen.getByText("Signing 0 of 2…")).toBeInTheDocument();
    // The second signature waits for the first to settle.
    expect(onSign).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveFirst();
    });

    await waitFor(() => expect(onSign).toHaveBeenCalledTimes(2));
    expect(onSign).toHaveBeenNthCalledWith(2, "ord_2", { silent: true });
    await waitFor(() =>
      expect(screen.getByTestId("pending-approvals-bulk-summary")).toHaveTextContent(
        "Bulk sign complete: 2 signed."
      )
    );
    expect(screen.queryByTestId("pending-approvals-bulk-bar")).not.toBeInTheDocument();
  });

  it("keeps per-row success and failure status after a batch settles", async () => {
    const onSign = vi.fn((orderId: string) => {
      if (orderId === "ord_2") {
        return Promise.reject(new Error("Signer is not authorized"));
      }
      return Promise.resolve();
    });

    renderQueue({
      items: [item({ orderId: "ord_1" }), item({ orderId: "ord_2" })],
      onSign,
    });

    fireEvent.click(screen.getByRole("checkbox", { name: "Select ord_1" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Select ord_2" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign selected (2)" }));

    await waitFor(() =>
      expect(screen.getByTestId("pending-approvals-bulk-summary")).toHaveTextContent(
        "Bulk sign complete: 1 signed, 1 failed."
      )
    );
    expect(screen.getByTestId("pending-approval-ord_1")).toHaveTextContent("Signed");
    expect(screen.getByRole("alert")).toHaveTextContent("Signer is not authorized");
    const results = screen.getByTestId("pending-approvals-bulk-results");
    expect(results).toHaveTextContent("ord_1: Signed");
    expect(results).toHaveTextContent("ord_2: Failed — Signer is not authorized");
    expect(screen.queryByTestId("pending-approvals-bulk-bar")).not.toBeInTheDocument();
  });

  it("disables row actions and checkboxes while a batch is running", async () => {
    let resolveFirst!: () => void;
    const onSign = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveFirst = resolve;
        })
    );

    renderQueue({ items: [item({ orderId: "ord_1" })], onSign });

    fireEvent.click(screen.getByRole("checkbox", { name: "Select ord_1" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign selected (1)" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Sign selected (1)" })).toBeDisabled()
    );
    expect(screen.getByRole("checkbox", { name: "Select ord_1" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Approve & sign" })).toBeDisabled();

    await act(async () => {
      resolveFirst();
    });
  });
});
