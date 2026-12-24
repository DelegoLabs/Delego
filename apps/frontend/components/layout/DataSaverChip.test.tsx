import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { DataSaverChip } from "./DataSaverChip";

const STORAGE_KEY = "delego-data-saver-mode";

describe("DataSaverChip", () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.dataSaver;
  });

  it("stays visible when off and opens a popover describing the savings", async () => {
    const user = userEvent.setup();
    render(<DataSaverChip />);

    const trigger = await screen.findByRole("button", {
      name: "Data saver off. Configure data saver",
    });
    await user.click(trigger);

    expect(
      screen.getByRole("dialog", { name: "Data saver settings" })
    ).toBeInTheDocument();
    expect(screen.getByText("Link prefetching is disabled.")).toBeInTheDocument();
    expect(
      screen.getByText("Animations and transitions are minimized.")
    ).toBeInTheDocument();
  });

  it("toggles the persisted data saver mode and applies reduced motion", async () => {
    const user = userEvent.setup();
    render(<DataSaverChip />);

    await user.click(
      await screen.findByRole("button", {
        name: "Data saver off. Configure data saver",
      })
    );
    await user.click(
      screen.getByRole("button", { name: "Turn data saver on" })
    );

    expect(localStorage.getItem(STORAGE_KEY)).toBe("on");
    await waitFor(() => {
      expect(document.documentElement.dataset.dataSaver).toBe("true");
      expect(
        screen.getByRole("button", {
          name: "Data saver on. Configure data saver",
        })
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Turn data saver off" }));
    expect(localStorage.getItem(STORAGE_KEY)).toBe("off");
    await waitFor(() =>
      expect(document.documentElement.dataset.dataSaver).toBe("false")
    );
  });

  it("closes the popover with Escape", async () => {
    const user = userEvent.setup();
    render(<DataSaverChip />);
    await user.click(
      await screen.findByRole("button", {
        name: "Data saver off. Configure data saver",
      })
    );

    fireEvent.keyDown(document, { key: "Escape" });

    expect(
      screen.queryByRole("dialog", { name: "Data saver settings" })
    ).not.toBeInTheDocument();
  });
});
