import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../messages/en.json";
import deMessages from "../../messages/de.json";

const listCachedReads = vi.fn();
const clearCachedReads = vi.fn();
vi.mock("../../lib/offlineCache", () => ({
  listCachedReads: () => listCachedReads(),
  clearCachedReads: () => clearCachedReads(),
}));

import OfflinePage from "./page";

function renderPage(locale: "en" | "de") {
  const messages = locale === "en" ? enMessages : deMessages;
  return render(
    <NextIntlClientProvider locale={locale} messages={messages}>
      <OfflinePage />
    </NextIntlClientProvider>
  );
}

describe("OfflinePage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    listCachedReads.mockReset();
    clearCachedReads.mockReset();
  });

  it("renders the offline copy from the en catalog", async () => {
    listCachedReads.mockResolvedValue([]);
    renderPage("en");

    expect(
      screen.getByRole("heading", { level: 1, name: "You're offline" })
    ).toBeInTheDocument();
    expect(screen.getByText("Available offline")).toBeInTheDocument();
    expect(
      await screen.findByText(enMessages.offline.page.empty)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try again" })
    ).toBeInTheDocument();
  });

  it("interpolates the saved time for cached reads", async () => {
    const cachedAt = new Date("2026-01-02T03:04:05Z");
    listCachedReads.mockResolvedValue([
      { url: "/orders", label: "Orders", cachedAt, sizeBytes: 2048 },
    ]);
    renderPage("en");

    expect(
      await screen.findByText(/saved/i)
    ).toBeInTheDocument();
    expect(screen.getByTestId("offline-cache-size")).toHaveTextContent(
      "2.0 KB"
    );
  });

  it("clears cached pages after confirmation and refreshes the list", async () => {
    listCachedReads
      .mockResolvedValueOnce([
        { url: "/orders", label: "Orders", cachedAt: null, sizeBytes: 1024 },
      ])
      .mockResolvedValueOnce([]);
    clearCachedReads.mockResolvedValue(true);
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage("en");

    const button = await screen.findByRole("button", {
      name: enMessages.offline.page.clearButton,
    });
    fireEvent.click(button);

    await waitFor(() => expect(clearCachedReads).toHaveBeenCalledOnce());
    expect(confirmSpy).toHaveBeenCalledWith(
      enMessages.offline.page.clearConfirm
    );
    expect(
      await screen.findByText(enMessages.offline.page.empty)
    ).toBeInTheDocument();
    expect(screen.getByText(enMessages.offline.page.cleared)).toBeInTheDocument();
  });

  it("does not clear cached pages when confirmation is cancelled", async () => {
    listCachedReads.mockResolvedValue([
      { url: "/orders", label: "Orders", cachedAt: null, sizeBytes: 1024 },
    ]);
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderPage("en");

    const button = await screen.findByRole("button", {
      name: enMessages.offline.page.clearButton,
    });
    fireEvent.click(button);

    expect(clearCachedReads).not.toHaveBeenCalled();
  });

  it("renders translated copy in German", async () => {
    listCachedReads.mockResolvedValue([]);
    renderPage("de");

    expect(
      screen.getByRole("heading", { level: 1, name: "Du bist offline" })
    ).toBeInTheDocument();
    expect(screen.getByText("Offline verfügbar")).toBeInTheDocument();
    expect(
      await screen.findByText(deMessages.offline.page.empty)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Erneut versuchen" })
    ).toBeInTheDocument();
  });
});
