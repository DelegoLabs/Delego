// @vitest-environment jsdom

import { describe, it, expect, beforeEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiUnreachableBanner } from "./ApiUnreachableBanner";
import {
  reportApiReachable,
  reportApiUnreachable,
  resetApiReachabilityForTesting,
} from "../../lib/apiReachability";
import { disableDemoMode, enableDemoMode } from "../../lib/demoMode";

describe("ApiUnreachableBanner (#1442)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    disableDemoMode();
    resetApiReachabilityForTesting();
  });

  it("renders nothing when the API is reachable", async () => {
    render(<ApiUnreachableBanner />);
    await waitFor(() => {
      expect(screen.queryByRole("status")).toBeNull();
    });
  });

  it("renders a single dismissible banner with a Launch Demo Mode link when unreachable", async () => {
    const user = userEvent.setup();
    render(<ApiUnreachableBanner />);

    act(() => {
      reportApiUnreachable();
    });

    const banner = await screen.findByRole("status");
    expect(banner).toHaveTextContent(/Delego API is unreachable/i);

    const demoLink = screen.getByRole("link", { name: "Launch Demo Mode" });
    expect(demoLink).toHaveAttribute("href", "/demo");

    await user.click(screen.getByRole("button", { name: "Dismiss API notice" }));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("hides automatically once the API becomes reachable again", async () => {
    render(<ApiUnreachableBanner />);

    act(() => {
      reportApiUnreachable();
    });
    expect(await screen.findByRole("status")).toBeInTheDocument();

    act(() => {
      reportApiReachable();
    });
    await waitFor(() => {
      expect(screen.queryByRole("status")).toBeNull();
    });
  });

  it("never renders when demo mode is active", async () => {
    enableDemoMode();
    reportApiUnreachable();
    render(<ApiUnreachableBanner />);

    await waitFor(() => {
      expect(screen.queryByRole("status")).toBeNull();
    });
  });
});
