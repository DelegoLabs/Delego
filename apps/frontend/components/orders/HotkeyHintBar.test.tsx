import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@delegolabs/types";
import { HotkeyHintBar } from "./HotkeyHintBar";
import { VirtualApprovalList } from "./VirtualApprovalList";

vi.mock("./ApprovalCard", () => ({ ApprovalCard: () => null }));
vi.mock("./UndoSnackbar", () => ({ UndoSnackbar: () => null }));

const HINTS = { name: "Keyboard shortcut hints" };
const DISMISS = { name: "Dismiss keyboard hints" };

function renderList(queue: Order[]) {
  render(
    <VirtualApprovalList
      queue={queue}
      pendingIds={new Set()}
      pendingOfflineIds={new Set()}
      onApprove={vi.fn()}
      onReject={vi.fn()}
      onOpenDrawer={vi.fn()}
      drawerOpen={false}
    />
  );
}

const ORDER = { id: "order_1" } as unknown as Order;

describe("approval queue keyboard hints (#1456)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("lists the queue keys", () => {
    render(<HotkeyHintBar onShowAll={vi.fn()} />);

    const bar = screen.getByRole("group", HINTS);
    expect(Array.from(bar.querySelectorAll("kbd"), (k) => k.textContent)).toEqual([
      "j / k",
      "a",
      "r",
      "Enter",
    ]);
  });

  it("stays dismissed after the page is opened again", () => {
    const first = render(<HotkeyHintBar onShowAll={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", DISMISS));
    expect(screen.queryByRole("group", HINTS)).not.toBeInTheDocument();
    first.unmount();

    render(<HotkeyHintBar onShowAll={vi.fn()} />);

    expect(screen.queryByRole("group", HINTS)).not.toBeInTheDocument();
  });

  it("opens the cheat sheet from the approval queue", () => {
    renderList([ORDER]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "All shortcuts" }));

    expect(
      screen.getByRole("dialog", { name: "Keyboard shortcuts" })
    ).toBeInTheDocument();
  });

  it("is not shown when there is nothing to approve", () => {
    renderList([]);
    expect(screen.queryByRole("group", HINTS)).not.toBeInTheDocument();
  });
});
