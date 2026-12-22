import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NetworkToggle } from "./NetworkToggle";

const setNetwork = vi.hoisted(() => vi.fn());

vi.mock("../../hooks/useNetwork", () => ({
  useNetwork: () => ({
    networkId: "testnet",
    network: { id: "testnet", label: "Testnet", isLive: false },
    networks: [
      { id: "testnet", label: "Testnet", isLive: false },
      { id: "mainnet", label: "Mainnet", isLive: true },
    ],
    setNetwork,
    hydrated: true,
  }),
}));

vi.mock("../help/HelpLink", () => ({
  HelpLink: () => null,
}));

async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: /Active network/ }));
  return screen.getByRole("option", { name: /Mainnet/ });
}

describe("NetworkToggle live-network confirmation (#1329)", () => {
  beforeEach(() => {
    setNetwork.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks for confirmation before switching to a live network", async () => {
    const confirmSpy = vi.spyOn(window, "confirm");
    const user = userEvent.setup();
    render(<NetworkToggle />);

    await user.click(await openMenu(user));

    expect(screen.getByRole("dialog")).toHaveAccessibleName(
      "Switch to Mainnet?"
    );
    expect(setNetwork).not.toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it("switches after the confirmation is accepted and returns focus", async () => {
    const user = userEvent.setup();
    render(<NetworkToggle />);

    await user.click(await openMenu(user));
    await user.click(screen.getByRole("button", { name: "Switch to Mainnet" }));

    expect(setNetwork).toHaveBeenCalledWith("mainnet");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /Active network/ })
      ).toHaveFocus()
    );
  });

  it("keeps the current network when the confirmation is cancelled", async () => {
    const user = userEvent.setup();
    render(<NetworkToggle />);

    await user.click(await openMenu(user));
    await user.click(screen.getByRole("button", { name: "Stay on testnet" }));

    expect(setNetwork).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the current network when Escape dismisses the dialog", async () => {
    const user = userEvent.setup();
    render(<NetworkToggle />);

    await user.click(await openMenu(user));
    await user.keyboard("{Escape}");

    expect(setNetwork).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
