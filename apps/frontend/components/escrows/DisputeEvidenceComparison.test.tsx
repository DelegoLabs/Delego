import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { http, HttpResponse } from "msw";
import { server } from "../../mocks/server";
import { DisputeEvidenceComparison } from "./DisputeEvidenceComparison";
import type { DisputeEvidenceBundle } from "../../types/dispute-evidence";
import messages from "../../messages/en.json";

const { downloadBlobMock } = vi.hoisted(() => ({ downloadBlobMock: vi.fn() }));
vi.mock("../../lib/download", () => ({
  downloadBlob: downloadBlobMock,
}));

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      {ui}
    </NextIntlClientProvider>
  );
}

describe("DisputeEvidenceComparison", () => {
  const mockEvidence: DisputeEvidenceBundle = {
    disputeId: "dispute-123",
    buyerStatement: "Item not received",
    buyerImages: ["https://example.com/image1.jpg"],
    merchantStatement: "Item was delivered",
    merchantImages: ["https://example.com/proof1.jpg"],
    resolutionDeadline: "2099-01-01T00:00:00.000Z",
    status: "under_review",
  };

  it("renders buyer and merchant evidence sections", () => {
    renderWithIntl(<DisputeEvidenceComparison evidence={mockEvidence} />);
    
    expect(screen.getByText("Buyer Claim")).toBeInTheDocument();
    expect(screen.getByText("Merchant Response")).toBeInTheDocument();
    expect(screen.getByText("Item not received")).toBeInTheDocument();
    expect(screen.getByText("Item was delivered")).toBeInTheDocument();
  });

  it("displays status badge", () => {
    renderWithIntl(<DisputeEvidenceComparison evidence={mockEvidence} />);
    
    expect(screen.getByText("Under Review")).toBeInTheDocument();
  });

  it("renders countdown when deadline is provided", () => {
    renderWithIntl(<DisputeEvidenceComparison evidence={mockEvidence} />);

    expect(screen.getByRole("timer")).toBeInTheDocument();
  });

  it("does not render countdown for settled disputes", () => {
    const settledEvidence: DisputeEvidenceBundle = {
      ...mockEvidence,
      status: "settled",
    };

    renderWithIntl(<DisputeEvidenceComparison evidence={settledEvidence} />);

    expect(screen.queryByRole("timer")).not.toBeInTheDocument();
  });

  it("shows no response message when merchant has not responded", () => {
    const noResponseEvidence: DisputeEvidenceBundle = {
      ...mockEvidence,
      merchantStatement: undefined,
      merchantImages: undefined,
    };
    
    renderWithIntl(<DisputeEvidenceComparison evidence={noResponseEvidence} />);
    
    expect(screen.getByText("Merchant has not yet provided a response.")).toBeInTheDocument();
  });

  it("renders request button for open disputes without merchant response", () => {
    const openEvidence: DisputeEvidenceBundle = {
      ...mockEvidence,
      status: "open",
      merchantStatement: undefined,
      merchantImages: undefined,
    };

    renderWithIntl(<DisputeEvidenceComparison evidence={openEvidence} />);

    expect(screen.getByText("Request Merchant Response")).toBeInTheDocument();
  });

  it("requests more evidence and shows confirmation feedback", async () => {
    const openEvidence: DisputeEvidenceBundle = {
      ...mockEvidence,
      status: "open",
      merchantStatement: undefined,
      merchantImages: undefined,
    };
    const requestMock = vi.fn();
    server.use(
      http.post("https://api.example.com/disputes/dispute-123/request-evidence", () => {
        requestMock();
        return HttpResponse.json({ data: { requested: true }, error: null });
      })
    );

    renderWithIntl(<DisputeEvidenceComparison evidence={openEvidence} />);
    await userEvent.click(screen.getByRole("button", { name: "Request Merchant Response" }));

    expect(requestMock).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Merchant response requested.")).toBeInTheDocument();
  });

  it("displays arbitrator verdict when available", () => {
    const evidenceWithVerdict: DisputeEvidenceBundle = {
      ...mockEvidence,
      arbitratorVerdict: "Ruling in favor of buyer",
      status: "settled",
    };
    
    renderWithIntl(<DisputeEvidenceComparison evidence={evidenceWithVerdict} />);
    
    expect(screen.getByText("Arbitrator Verdict")).toBeInTheDocument();
    expect(screen.getByText("Ruling in favor of buyer")).toBeInTheDocument();
  });

  it("renders image thumbnails for buyer evidence", () => {
    renderWithIntl(<DisputeEvidenceComparison evidence={mockEvidence} />);
    
    const buyerImages = screen.getAllByAltText(/Buyer evidence/);
    expect(buyerImages).toHaveLength(1);
  });

  it("renders image thumbnails for merchant evidence", () => {
    renderWithIntl(<DisputeEvidenceComparison evidence={mockEvidence} />);
    
    const merchantImages = screen.getAllByAltText(/Merchant proof/);
    expect(merchantImages).toHaveLength(1);
  });

  it("displays photo count badges per party", () => {
    const multiPhotoEvidence: DisputeEvidenceBundle = {
      ...mockEvidence,
      buyerImages: ["https://example.com/image1.jpg", "https://example.com/image2.jpg"],
      merchantImages: ["https://example.com/proof1.jpg"],
    };

    renderWithIntl(<DisputeEvidenceComparison evidence={multiPhotoEvidence} />);

    const buyerRegion = screen.getByRole("region", {
      name: "Buyer evidence for dispute dispute-123",
    });
    const merchantRegion = screen.getByRole("region", {
      name: "Merchant counter-evidence for dispute dispute-123",
    });

    expect(within(buyerRegion).getByText("2 photos")).toBeInTheDocument();
    expect(within(merchantRegion).getByText("1 photo")).toBeInTheDocument();
  });

  it("shows a zero photo badge for a party without images", () => {
    const noResponseEvidence: DisputeEvidenceBundle = {
      ...mockEvidence,
      merchantStatement: undefined,
      merchantImages: undefined,
    };

    renderWithIntl(<DisputeEvidenceComparison evidence={noResponseEvidence} />);

    const merchantRegion = screen.getByRole("region", {
      name: "Merchant counter-evidence for dispute dispute-123",
    });
    expect(within(merchantRegion).getByText("0 photos")).toBeInTheDocument();
  });

  it("exports the evidence bundle summary with counts and metadata", async () => {
    downloadBlobMock.mockClear();
    renderWithIntl(<DisputeEvidenceComparison evidence={mockEvidence} />);

    await userEvent.click(
      screen.getByRole("button", { name: "Export Evidence Summary" })
    );

    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
    const [filename, blob] = downloadBlobMock.mock.calls[0];
    expect(filename).toBe("evidence-summary-dispute-123.json");
    expect(blob.type).toBe("application/json;charset=utf-8");

    const summary = JSON.parse(await blob.text());
    expect(summary).toMatchObject({
      disputeId: "dispute-123",
      status: "under_review",
      resolutionDeadline: "2099-01-01T00:00:00.000Z",
      buyer: {
        statement: "Item not received",
        photoCount: 1,
        images: ["https://example.com/image1.jpg"],
      },
      merchant: {
        responded: true,
        statement: "Item was delivered",
        photoCount: 1,
        images: ["https://example.com/proof1.jpg"],
      },
    });
    expect(summary.exportedAt).toEqual(expect.any(String));
  });
});
