import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DelegationWizard } from "./DelegationWizard";

const discardDraft = vi.hoisted(() => vi.fn());

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("../../hooks/useDelegationWizardDraft", () => ({
  useDelegationWizardDraft: () => ({
    draft: {
      agentId: "agent-1",
      walletId: "wallet-1",
      label: "",
      permissionLevel: "AUTO_APPROVE",
      maxPerTransaction: "0",
      maxTotal: "0",
      allowedMerchants: [],
      unrestrictedMerchants: true,
      allowedCategories: "",
      expiresAt: "",
      yieldEnabled: false,
      escrowTimeoutDays: "7",
    },
    updateDraft: vi.fn(),
    stepIndex: 0,
    stepId: "agent",
    goToStep: vi.fn(),
    hasStoredDraft: false,
    resumeDraft: vi.fn(),
    discardDraft,
    clearDraft: vi.fn(),
    hydrated: true,
  }),
}));

vi.mock("../../hooks/useAnnounce", () => ({
  useAnnounce: () => ({ announce: vi.fn() }),
}));

vi.mock("../../hooks/useDemoModeGuard", () => ({
  useDemoModeGuard: () => ({
    isDemoMode: false,
    guard: <T,>(fn: T) => fn,
  }),
  DEMO_MODE_BLOCKED_MESSAGE: "Demo mode is read-only.",
}));

vi.mock("../../lib/session", () => ({
  consumeSessionInterrupted: () => false,
}));

vi.mock("./wizard/WizardStepAgent", () => ({
  WizardStepAgent: () => null,
}));
vi.mock("./wizard/WizardStepScope", () => ({
  WizardStepScope: () => null,
}));
vi.mock("./wizard/WizardStepLimits", () => ({
  WizardStepLimits: () => null,
}));
vi.mock("./wizard/WizardStepReview", () => ({
  WizardStepReview: () => null,
}));

describe("DelegationWizard cancel confirmation (#1329)", () => {
  beforeEach(() => {
    discardDraft.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks before discarding a dirty draft", async () => {
    const confirmSpy = vi.spyOn(window, "confirm");
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(<DelegationWizard onSubmit={vi.fn()} onCancel={onCancel} />);

    await user.click(screen.getByRole("button", { name: "cancel" }));

    expect(
      screen.getByRole("dialog", {
        name: "cancelConfirmTitle",
      })
    ).toBeInTheDocument();
    expect(discardDraft).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it("focuses the safe Cancel action inside the dialog", async () => {
    const user = userEvent.setup();
    render(<DelegationWizard onSubmit={vi.fn()} onCancel={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "cancel" }));

    const dialog = screen.getByRole("dialog");
    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "cancel" })
      ).toHaveFocus()
    );
  });

  it("discards the draft and cancels after confirmation", async () => {
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(<DelegationWizard onSubmit={vi.fn()} onCancel={onCancel} />);

    await user.click(screen.getByRole("button", { name: "cancel" }));
    await user.click(
      screen.getByRole("button", {
        name: "cancelConfirmAction",
      })
    );

    expect(discardDraft).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the draft when cancellation is dismissed", async () => {
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(<DelegationWizard onSubmit={vi.fn()} onCancel={onCancel} />);

    await user.click(screen.getByRole("button", { name: "cancel" }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "cancel",
      })
    );

    expect(discardDraft).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the draft when Escape dismisses the dialog", async () => {
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(<DelegationWizard onSubmit={vi.fn()} onCancel={onCancel} />);

    await user.click(screen.getByRole("button", { name: "cancel" }));
    await user.keyboard("{Escape}");

    expect(discardDraft).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
