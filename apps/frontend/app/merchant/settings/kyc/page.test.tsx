import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../../../messages/en.json";
import MerchantKycSettingsPage from "./page";

function renderPage() {
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <MerchantKycSettingsPage />
    </NextIntlClientProvider>
  );
}

describe("MerchantKycSettingsPage (#1013)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          emailVerified: false,
          businessEntityVerified: false,
        }),
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders the three tier requirements with a domain verification link", async () => {
    renderPage();
    expect(
      screen.getByRole("heading", { level: 1, name: "Identity verification" })
    ).toBeInTheDocument();
    const region = await screen.findByRole("region", { name: "Verification tier" });
    const list = within(region).getByRole("list");
    const items = within(list).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining("Email address verified"),
      expect.stringContaining("Business domain verified"),
      expect.stringContaining("On-chain business entity verified"),
    ]);
    expect(
      screen.getByRole("link", { name: "Verify now: Business domain verified" })
    ).toHaveAttribute("href", "/merchant/register");
  });

  it("reflects a domain verified during onboarding", async () => {
    window.localStorage.setItem(
      "delego_merchant_onboarding",
      JSON.stringify({ isDomainVerified: true })
    );
    renderPage();
    const region = await screen.findByRole("region", { name: "Verification tier" });
    const list = within(region).getByRole("list");
    const items = within(list).getAllByRole("listitem");
    await screen.findByText("1 of 3 verifications complete");
    expect(items[1]).toHaveAttribute("data-state", "verified");
  });

  it("shows submitted and reviewed document events with a re-upload prompt when rejected", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          emailVerified: true,
          businessEntityVerified: false,
          kycDocuments: [
            {
              documentId: "doc-1",
              documentType: "id_card",
              status: "rejected",
              uploadedAt: "2025-03-01T10:00:00.000Z",
              updatedAt: "2025-03-02T12:30:00.000Z",
              reason: "The image is blurry.",
            },
            {
              documentId: "doc-2",
              documentType: "passport",
              status: "pending",
              uploadedAt: "2025-03-03T09:00:00.000Z",
            },
          ],
        }),
      })
    );

    renderPage();

    const timeline = await screen.findByRole("region", { name: "Document review timeline" });
    expect(within(timeline).getByText("Pending review")).toBeInTheDocument();
    expect(within(timeline).getByText("Rejected")).toBeInTheDocument();
    expect(within(timeline).getByText("The image is blurry.")).toBeInTheDocument();
    expect(within(timeline).getByRole("link", { name: "Re-upload ID card" })).toHaveAttribute(
      "href",
      "/merchant/register"
    );
    expect(
      timeline.querySelector('time[datetime="2025-03-02T12:30:00.000Z"]')
    ).toBeInTheDocument();
  });
});
