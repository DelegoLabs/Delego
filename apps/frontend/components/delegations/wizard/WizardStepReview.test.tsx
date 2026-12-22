import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import enMessages from "../../../messages/en.json";
import deMessages from "../../../messages/de.json";
import type { DelegationWizardDraft } from "../../../lib/delegationWizard";
import { formatDate } from "../../../lib/intl";
import { WizardStepReview } from "./WizardStepReview";

vi.mock("../../../hooks/useCurrency", () => ({
  useCurrency: () => ({
    currencyId: "xlm",
    rate: { xlmUsdRate: 0.12 },
  }),
}));

const draft: DelegationWizardDraft = {
  agentId: "agent-1",
  label: "Travel Bot",
  walletId: "wallet-1",
  permissionLevel: "AUTO_APPROVE",
  maxPerTransaction: "50000000",
  maxTotal: "500000000",
  unrestrictedMerchants: true,
  allowedMerchants: [],
  allowedCategories: "",
  expiresAt: "2026-12-15T12:00:00Z",
  yieldEnabled: false,
  escrowTimeoutDays: "7",
};

describe("WizardStepReview (#1437)", () => {
  it("formats expiry dates according to the active next-intl locale (en vs de)", () => {
    const opts: Intl.DateTimeFormatOptions = {
      year: "numeric",
      month: "short",
      day: "numeric",
    };
    const expectedEn = formatDate(new Date(draft.expiresAt), "en", opts);
    const expectedDe = formatDate(new Date(draft.expiresAt), "de", opts);
    expect(expectedDe).not.toBe(expectedEn);

    const { unmount } = render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <WizardStepReview draft={draft} />
      </NextIntlClientProvider>
    );
    expect(screen.getByText(expectedEn)).toBeInTheDocument();
    unmount();

    render(
      <NextIntlClientProvider locale="de" messages={deMessages}>
        <WizardStepReview draft={draft} />
      </NextIntlClientProvider>
    );
    expect(screen.getByText(expectedDe)).toBeInTheDocument();
  });
});
