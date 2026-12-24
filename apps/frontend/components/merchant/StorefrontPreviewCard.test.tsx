import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StorefrontPreviewCard } from "./StorefrontPreviewCard";

function renderCard(overrides: Partial<Parameters<typeof StorefrontPreviewCard>[0]> = {}) {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const onVerifyDomain = vi.fn().mockResolvedValue({ valid: true, signingKey: "GABC" });
  render(
    <StorefrontPreviewCard
      merchantId="merchant-1"
      initialStoreName="Acme Groceries"
      initialDescription="Fresh produce, delivered."
      initialAnnouncement={{
        text: "Holiday shipping: orders ship in 48 hours",
        bannerType: "warning",
        linkUrl: "/shipping",
      }}
      initialDomain="acme.example.com"
      initialDomainVerified={false}
      onSave={onSave}
      onVerifyDomain={onVerifyDomain}
      {...overrides}
    />
  );
  return { onSave, onVerifyDomain };
}

describe("StorefrontPreviewCard", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it("renders the storefront preview, announcement bar, badge, and public store link", () => {
    renderCard();

    expect(screen.getByTestId("storefront-preview-card")).toBeInTheDocument();
    const preview = screen.getByTestId("storefront-preview");
    expect(preview).toHaveTextContent("Acme Groceries");
    expect(preview).toHaveTextContent("Fresh produce, delivered.");
    expect(
      screen.getByText("Holiday shipping: orders ship in 48 hours")
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("storefront-preview-domain-badge")
    ).toHaveTextContent("Domain not verified");

    const link = screen.getByRole("link", { name: "View Public Store" });
    expect(link).toHaveAttribute("href", "/store/merchant-1");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("updates the preview live before saving", async () => {
    const user = userEvent.setup();
    const { onSave } = renderCard();

    const nameInput = screen.getByLabelText(/store name/i);
    await user.clear(nameInput);
    await user.type(nameInput, "New Name Store");

    const descriptionInput = screen.getByLabelText(/store description/i);
    await user.clear(descriptionInput);
    await user.type(descriptionInput, "Updated description");

    const announcementInput = screen.getByLabelText(/announcement text/i);
    await user.clear(announcementInput);
    await user.type(announcementInput, "Free shipping today");

    await user.selectOptions(
      screen.getByLabelText(/announcement type/i),
      "promotion"
    );

    const preview = screen.getByTestId("storefront-preview");
    expect(preview).toHaveTextContent("New Name Store");
    expect(preview).toHaveTextContent("Updated description");
    expect(preview).toHaveTextContent("Free shipping today");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("hides the announcement bar when the text is cleared", async () => {
    const user = userEvent.setup();
    renderCard();

    await user.clear(screen.getByLabelText(/announcement text/i));

    expect(
      screen.queryByText("Holiday shipping: orders ship in 48 hours")
    ).not.toBeInTheDocument();
  });

  it("verifies a domain and shows the verification badge", async () => {
    const user = userEvent.setup();
    const { onVerifyDomain } = renderCard();

    await user.click(screen.getByRole("button", { name: "Verify domain" }));

    await waitFor(() =>
      expect(onVerifyDomain).toHaveBeenCalledWith(
        "acme.example.com",
        "merchant-1"
      )
    );
    expect(
      await screen.findByTestId("verification-badge-verified")
    ).toBeInTheDocument();
    expect(screen.getByText(/Domain verified\. SIGNING_KEY: GABC/)).toBeInTheDocument();
  });

  it("shows validation and verification errors", async () => {
    const user = userEvent.setup();
    const { onVerifyDomain } = renderCard({
      onVerifyDomain: vi.fn().mockResolvedValue({
        valid: false,
        error: "SIGNING_KEY does not match.",
      }),
    });

    const domainInput = screen.getByLabelText(/custom domain/i);
    await user.clear(domainInput);
    await user.click(screen.getByRole("button", { name: "Verify domain" }));

    expect(
      await screen.findByText(/enter a valid domain name/i)
    ).toBeInTheDocument();
    expect(onVerifyDomain).not.toHaveBeenCalled();

    await user.type(domainInput, "store.example.com");
    await user.click(screen.getByRole("button", { name: "Verify domain" }));

    expect(
      await screen.findByText("SIGNING_KEY does not match.")
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("storefront-preview-domain-badge")
    ).toHaveTextContent("Domain not verified");
  });

  it("saves the storefront profile with whitelisted fields", async () => {
    const user = userEvent.setup();
    const { onSave } = renderCard();

    await user.click(
      screen.getByRole("button", { name: "Save storefront profile" })
    );

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        displayName: "Acme Groceries",
        description: "Fresh produce, delivered.",
        announcement: {
          text: "Holiday shipping: orders ship in 48 hours",
          bannerType: "warning",
          linkUrl: "/shipping",
        },
      })
    );
    expect(screen.getByText("Storefront profile saved.")).toBeInTheDocument();
  });

  it("rejects an empty store name and unsafe announcement link", async () => {
    const { onSave } = renderCard();

    const nameInput = screen.getByLabelText(/store name/i);
    fireEvent.change(nameInput, { target: { value: "   " } });
    fireEvent.submit(screen.getByRole("button", { name: "Save storefront profile" }).closest("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Store name is required."
    );
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(nameInput, { target: { value: "Acme" } });
    fireEvent.change(screen.getByLabelText(/announcement link/i), {
      target: { value: "javascript:alert(1)" },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Save storefront profile" }).closest("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Announcement link must be a path starting with / or an http(s) URL."
    );
    expect(onSave).not.toHaveBeenCalled();
  });
});
