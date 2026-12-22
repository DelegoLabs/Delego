import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NetworkProvider } from "../../hooks/useNetwork";
import { NETWORK_STORAGE_KEY } from "../../lib/networks";
import { NetworkToggle } from "./NetworkToggle";

function Providers({ children }: { children: React.ReactNode }) {
  return <NetworkProvider>{children}</NetworkProvider>;
}

describe("NetworkToggle", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("renders a high-visibility Testnet pill with a tooltip", async () => {
    render(<NetworkToggle />, { wrapper: Providers });

    const pill = await screen.findByTestId("active-network-pill");
    await waitFor(() => expect(pill).toHaveAttribute("data-network", "testnet"));

    expect(pill).toHaveAccessibleName(/Active network: Testnet/i);
    expect(pill).toHaveAttribute(
      "title",
      expect.stringContaining("test funds only")
    );
    expect(pill.className).toContain("testnet");
  });

  it("renders a distinct emerald Mainnet pill with a real-funds tooltip", async () => {
    window.localStorage.setItem(NETWORK_STORAGE_KEY, "mainnet");

    render(<NetworkToggle />, { wrapper: Providers });

    const pill = await screen.findByTestId("active-network-pill");
    await waitFor(() => expect(pill).toHaveAttribute("data-network", "mainnet"));

    expect(pill).toHaveAccessibleName(/Active network: Mainnet.*real funds/i);
    expect(pill).toHaveAttribute(
      "title",
      expect.stringContaining("real funds")
    );
    expect(pill.className).toContain("mainnet");
    expect(pill.className).toContain("live");
  });

  it("asks for confirmation before switching to Mainnet", async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);

    render(<NetworkToggle />, { wrapper: Providers });

    const pill = await screen.findByTestId("active-network-pill");
    await waitFor(() => expect(pill).toHaveAttribute("data-network", "testnet"));

    await user.click(pill);
    const mainnetOption = await screen.findByRole("option", {
      name: /Mainnet/i,
    });
    await user.click(mainnetOption);

    expect(confirmSpy).toHaveBeenCalledWith(
      expect.stringContaining("real funds")
    );
    expect(window.localStorage.getItem(NETWORK_STORAGE_KEY)).toBeNull();
    expect(pill).toHaveAttribute("data-network", "testnet");

    confirmSpy.mockRestore();
  });
});
