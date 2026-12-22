"use client";

import { Suspense, useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../messages/en.json";
import { clearResource } from "../../lib/suspenseResource";
import { AnalyticsEmptyState } from "./AnalyticsDashboard";

const { mockGetOrders } = vi.hoisted(() => ({
  mockGetOrders: vi.fn(),
}));

vi.mock("../../lib/api", () => ({
  api: {
    getOrders: (...args: unknown[]) => mockGetOrders(...args),
  },
}));

vi.mock("@delegolabs/api-generated", () => ({
  adaptOrders: (orders: unknown[]) => orders,
}));

function renderEmptyState() {
  const onPreviewChange = vi.fn();

  function PreviewHarness() {
    const [preview, setPreview] = useState(false);
    return (
      <AnalyticsEmptyState
        preview={preview}
        onPreviewChange={(next) => {
          onPreviewChange(next);
          setPreview(next);
        }}
      />
    );
  }

  return {
    onPreviewChange,
    ...render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <Suspense fallback={<p>Loading analytics…</p>}>
          <PreviewHarness />
        </Suspense>
      </NextIntlClientProvider>
    ),
  };
}

describe("AnalyticsEmptyState", () => {
  beforeEach(() => {
    clearResource();
    mockGetOrders.mockReset();
  });

  it("offers a sample-data preview when there are no orders", async () => {
    mockGetOrders.mockResolvedValue({ data: [], error: null });
    const user = userEvent.setup();
    const { onPreviewChange } = renderEmptyState();

    const toggle = await screen.findByRole("button", {
      name: "Preview with sample data",
    });
    expect(screen.getByText("No orders yet")).toBeInTheDocument();

    await user.click(toggle);

    expect(onPreviewChange).toHaveBeenCalledWith(true);
    expect(
      screen.getByRole("button", { name: "Turn off sample preview" })
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByText(
        "Sample preview is on. These values are illustrative and do not affect your account."
      )
    ).toBeInTheDocument();
  });

  it("does not show the empty-state prompt when orders exist", async () => {
    mockGetOrders.mockResolvedValue({ data: [{ id: "order-1" }], error: null });
    renderEmptyState();

    await waitFor(() => expect(screen.queryByText("Loading analytics…")).not.toBeInTheDocument());
    expect(
      screen.queryByRole("button", { name: "Preview with sample data" })
    ).not.toBeInTheDocument();
  });
});
