import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WidgetErrorBoundary } from "./WidgetErrorBoundary";

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", {
    configurable: true,
    get: () => value,
  });
}

function statusError(status: number): Error {
  const error = new Error("upstream failed") as Error & { status: number };
  error.status = status;
  return error;
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  setOnline(true);
});

afterEach(() => {
  vi.restoreAllMocks();
  setOnline(true);
});

describe("WidgetErrorBoundary recovery (#1330)", () => {
  it("explains an unreachable API and retries the widget", async () => {
    let failing = true;
    function Widget() {
      if (failing) throw new TypeError("Failed to fetch");
      return <p>widget ready</p>;
    }

    const user = userEvent.setup();
    render(
      <WidgetErrorBoundary name="orders" minHeight="8rem">
        <Widget />
      </WidgetErrorBoundary>
    );

    expect(screen.getByText("Can't reach Delego")).toBeInTheDocument();
    expect(screen.getByTestId("widget-error-code")).toHaveTextContent(
      "NETWORK"
    );
    expect(screen.queryByText(/Failed to fetch/)).not.toBeInTheDocument();

    failing = false;
    await user.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() =>
      expect(screen.getByText("widget ready")).toBeInTheDocument()
    );
  });

  it("shows an HTTP status hint for server failures", () => {
    function Widget(): never {
      throw statusError(503);
    }

    render(
      <WidgetErrorBoundary name="chart" minHeight="8rem">
        <Widget />
      </WidgetErrorBoundary>
    );

    expect(
      screen.getByText("Delego couldn't complete that request")
    ).toBeInTheDocument();
    expect(screen.getByTestId("widget-error-code")).toHaveTextContent(
      "HTTP 503"
    );
  });

  it("pauses retry while offline and re-enables it when the connection returns", async () => {
    setOnline(false);
    function Widget(): never {
      throw new TypeError("Failed to fetch");
    }

    render(
      <WidgetErrorBoundary name="wallet" minHeight="8rem">
        <Widget />
      </WidgetErrorBoundary>
    );

    await waitFor(() =>
      expect(screen.getByText("You're offline")).toBeInTheDocument()
    );
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retry).toBeDisabled();
    expect(screen.getByText(/Retry is paused/)).toBeInTheDocument();

    setOnline(true);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    await waitFor(() => expect(retry).toBeEnabled());
    expect(screen.queryByText(/Retry is paused/)).not.toBeInTheDocument();
  });

  it("keeps a generic explanation for unknown failures", () => {
    function Widget(): never {
      throw new Error("cannot read properties of null");
    }

    render(
      <WidgetErrorBoundary name="profile" minHeight="8rem">
        <Widget />
      </WidgetErrorBoundary>
    );

    expect(screen.getByText("Couldn't load this widget")).toBeInTheDocument();
    expect(screen.queryByTestId("widget-error-code")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
  });
});
