import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { NotificationCenter } from "./NotificationCenter";
import enMessages from "../../messages/en.json";

const mockUseNotifications = vi.fn();

vi.mock("../../hooks/useNotifications", async () => {
  const actual = await vi.importActual<
    typeof import("../../hooks/useNotifications")
  >("../../hooks/useNotifications");
  return {
    ...actual,
    useNotifications: () => mockUseNotifications(),
  };
});

function renderNotificationCenter(onClose: () => void) {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <NotificationCenter onClose={onClose} />
    </NextIntlClientProvider>
  );
}

function baseState(overrides: Record<string, unknown> = {}) {
  const notifications = (overrides.notifications as any[]) || [];
  const unreadCount =
    overrides.unreadCount !== undefined
      ? (overrides.unreadCount as number)
      : notifications.filter((n) => !n.read).length;
  return {
    notifications,
    unreadCount,
    mutedCount: 0,
    groupingEnabled: false,
    setGroupingEnabled: vi.fn(),
    markAllAsRead: vi.fn(),
    markDelegationAsRead: vi.fn(),
    clearAll: vi.fn(),
    markAsRead: vi.fn(),
    remove: vi.fn(),
    pruneNow: vi.fn(),
    ...overrides,
  };
}

describe("NotificationCenter", () => {
  it("renders as a labelled, modal dialog", () => {
    mockUseNotifications.mockReturnValue(baseState());
    renderNotificationCenter(() => {});

    const dialog = screen.getByRole("dialog", { name: /notifications/i });
    expect(dialog).toHaveAttribute("aria-modal", "true");
  });

  it("moves initial focus into the panel", () => {
    mockUseNotifications.mockReturnValue(
      baseState({
        notifications: [
          {
            id: "1",
            type: "info",
            title: "Hello",
            createdAt: Date.now(),
            read: false,
          },
        ],
      })
    );
    renderNotificationCenter(() => {});

    expect(
      screen.getByRole("button", { name: /mark all read/i })
    ).toHaveFocus();
  });

  it("falls back to focusing the panel container when empty (all action buttons disabled)", () => {
    mockUseNotifications.mockReturnValue(baseState());
    renderNotificationCenter(() => {});

    expect(
      screen.getByRole("dialog", { name: /notifications/i })
    ).toHaveFocus();
  });

  it("traps Tab focus within the panel", async () => {
    const user = userEvent.setup();
    mockUseNotifications.mockReturnValue(
      baseState({
        notifications: [
          {
            id: "1",
            type: "info",
            title: "Hello",
            createdAt: Date.now(),
            read: false,
          },
        ],
      })
    );
    renderNotificationCenter(() => {});

    const markAllRead = screen.getByRole("button", { name: /mark all read/i });
    expect(markAllRead).toHaveFocus();

    await user.tab({ shift: true });
    const focusables = document.querySelectorAll<HTMLElement>(
      "button:not([disabled]), a[href]"
    );
    expect(focusables[focusables.length - 1]).toHaveFocus();
  });

  it("filters notification items by category", async () => {
    const user = userEvent.setup();
    mockUseNotifications.mockReturnValue(
      baseState({
        groupingEnabled: false,
        notifications: [
          {
            id: "approval",
            type: "info",
            severity: "approval",
            title: "Approval needed",
            createdAt: Date.now(),
            read: false,
          },
          {
            id: "payment",
            type: "success",
            title: "Payment received",
            createdAt: Date.now(),
            read: false,
          },
          {
            id: "shipment",
            type: "info",
            title: "Package shipped",
            createdAt: Date.now(),
            read: false,
          },
        ],
      })
    );
    renderNotificationCenter(() => {});

    await user.click(screen.getByRole("button", { name: "Payments" }));

    expect(screen.getByText("Payment received")).toBeInTheDocument();
    expect(screen.queryByText("Approval needed")).not.toBeInTheDocument();
    expect(screen.queryByText("Package shipped")).not.toBeInTheDocument();
  });

  it("marks only visible grouped items read when a category is selected", async () => {
    const user = userEvent.setup();
    const markAsRead = vi.fn();
    const markDelegationAsRead = vi.fn();
    mockUseNotifications.mockReturnValue(
      baseState({
        groupingEnabled: true,
        markAsRead,
        markDelegationAsRead,
        notifications: [
          {
            id: "approval",
            type: "info",
            category: "approvals",
            title: "Approval needed",
            delegationId: "delegation-1",
            createdAt: Date.now(),
            read: false,
          },
          {
            id: "payment",
            type: "success",
            category: "payments",
            title: "Payment received",
            delegationId: "delegation-1",
            createdAt: Date.now() - 1,
            read: false,
          },
        ],
      })
    );
    renderNotificationCenter(() => {});

    await user.click(screen.getByRole("button", { name: "Payments" }));
    await user.click(screen.getByRole("button", { name: "Mark read" }));

    expect(markAsRead).toHaveBeenCalledOnce();
    expect(markAsRead).toHaveBeenCalledWith("payment");
    expect(markDelegationAsRead).not.toHaveBeenCalled();
  });

  it("announces when all notifications are marked as read", async () => {
    const user = userEvent.setup();
    const markAllAsRead = vi.fn();
    mockUseNotifications.mockReturnValue(
      baseState({
        notifications: [
          {
            id: "1",
            type: "info",
            title: "Hello",
            createdAt: Date.now(),
            read: false,
          },
        ],
        markAllAsRead,
      })
    );
    renderNotificationCenter(() => {});

    await user.click(screen.getByRole("button", { name: /mark all read/i }));

    expect(markAllAsRead).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("status")).toHaveTextContent(
      "All notifications marked as read."
    );
  });

  it("restores focus to the previously focused element on unmount", () => {
    mockUseNotifications.mockReturnValue(baseState());

    const trigger = document.createElement("button");
    document.body.appendChild(trigger);
    trigger.focus();

    const { unmount } = renderNotificationCenter(() => {});
    expect(
      screen.getByRole("dialog", { name: /notifications/i })
    ).toHaveFocus();

    unmount();
    expect(trigger).toHaveFocus();
    trigger.remove();
  });
});
