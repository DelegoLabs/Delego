import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { FeeSelector, type FeeTierOption } from "./FeeSelector.js";

const options: FeeTierOption[] = [
  { tier: "standard", label: "Standard (p50)", feeStroops: "100", estimatedSeconds: 15 },
  { tier: "fast", label: "Fast (p95)", feeStroops: "240", estimatedSeconds: 5 },
  { tier: "urgent", label: "Urgent (p99)", feeStroops: "800", estimatedSeconds: 5 },
];

describe("FeeSelector", () => {
  it("has no accessibility violations", async () => {
    const { container } = render(
      <FeeSelector selectedTier="fast" onChange={() => {}} options={options} />
    );
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it("defaults the recommended tier to Fast (p95) when that tier is selected", () => {
    render(<FeeSelector selectedTier="fast" onChange={() => {}} options={options} />);
    const fast = screen.getByRole("radio", { name: /Fast \(p95\)/ });
    expect(fast).toBeChecked();
    expect(screen.getByText("Recommended")).toBeDefined();
    expect(screen.getByText("240 stroops · ~5s")).toBeDefined();
  });

  it("renders tier names when live quotes are not loaded yet", () => {
    render(<FeeSelector selectedTier="fast" onChange={() => {}} />);
    expect(screen.getByText("Standard (p50)")).toBeDefined();
    expect(screen.getByText("Fast (p95)")).toBeDefined();
    expect(screen.getByText("Urgent (p99)")).toBeDefined();
  });

  it("reports the tier the user picks", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<FeeSelector selectedTier="fast" onChange={onChange} options={options} />);
    await user.tab();
    expect(screen.getByRole("radio", { name: /Fast \(p95\)/ })).toHaveFocus();
    await user.click(screen.getByRole("radio", { name: /Urgent \(p99\)/ }));
    expect(onChange).toHaveBeenCalledWith("urgent");
  });

  it("checks the controlled selection", () => {
    render(<FeeSelector selectedTier="standard" onChange={() => {}} options={options} />);
    expect(screen.getByRole("radio", { name: /Standard \(p50\)/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Fast \(p95\)/ })).not.toBeChecked();
  });
});

describe("FeeSelector confirmation and fiat estimates", () => {
  it("shows an approximate ledger confirmation time beside every tier", () => {
    render(<FeeSelector selectedTier="fast" onChange={() => {}} options={options} />);

    expect(screen.getAllByText("~5s ledger confirmation")).toHaveLength(3);
  });

  it("shows the confirmation time even before live quotes load", () => {
    render(<FeeSelector selectedTier="fast" onChange={() => {}} />);

    expect(screen.getAllByText("~5s ledger confirmation")).toHaveLength(3);
  });

  it("supports a custom ledger confirmation estimate", () => {
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        ledgerConfirmationSeconds={7}
      />,
    );

    expect(screen.getAllByText("~7s ledger confirmation")).toHaveLength(3);
  });

  it("has no accessibility violations with fiat estimates", async () => {
    const { container } = render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: 0.12, currency: "USD" }}
        locale="en-US"
      />,
    );
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it("shows a fiat estimate for each fee tier", () => {
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: 0.12 }}
        locale="en-US"
      />,
    );

    expect(screen.getByText("≈ $0.0000012")).toBeInTheDocument();
    expect(screen.getByText("≈ $0.00000288")).toBeInTheDocument();
    expect(screen.getByText("≈ $0.0000096")).toBeInTheDocument();
  });

  it("does not invent a fiat estimate when no rate is supplied", () => {
    render(<FeeSelector selectedTier="fast" onChange={() => {}} options={options} />);

    expect(screen.queryByText(/≈ \$/)).toBeNull();
    expect(screen.queryByRole("button", { name: "About fiat fee estimates" })).toBeNull();
  });

  it("omits fiat estimates and explains why for a missing or invalid rate", () => {
    const { rerender } = render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: Number.NaN }}
      />,
    );

    expect(screen.queryByText(/≈ \$/)).toBeNull();
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "Fiat estimates are unavailable because the XLM exchange rate is missing or invalid.",
    );

    rerender(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: 0 }}
      />,
    );
    expect(screen.queryByText(/≈ \$/)).toBeNull();

    rerender(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: -1 }}
      />,
    );
    expect(screen.queryByText(/≈ \$/)).toBeNull();
  });

  it("omits fiat estimates for an invalid currency code", () => {
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: 0.12, currency: "US" }}
      />,
    );

    expect(screen.queryByText(/≈ \$/)).toBeNull();
    expect(screen.getByRole("tooltip")).toHaveTextContent(/unavailable/);
  });

  it("formats fiat estimates in the requested currency", () => {
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: 0.1, currency: "EUR" }}
        locale="en-US"
      />,
    );

    expect(screen.getByText("≈ €0.0000024")).toBeInTheDocument();
  });

  it("marks an explicitly stale rate and explains the staleness", () => {
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: 0.12, isStale: true }}
        locale="en-US"
      />,
    );

    expect(screen.getByText("≈ $0.0000012 (stale)")).toBeInTheDocument();
    expect(screen.getByRole("tooltip")).toHaveTextContent(/may be out of date/);
  });

  it("treats an old updatedAt as stale", () => {
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: 0.12, updatedAt: Date.now() - 10 * 60 * 1000 }}
        locale="en-US"
      />,
    );

    expect(screen.getByText("≈ $0.0000012 (stale)")).toBeInTheDocument();
  });

  it("treats an invalid updatedAt as stale", () => {
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: 0.12, updatedAt: Number.NaN }}
        locale="en-US"
      />,
    );

    expect(screen.getByText("≈ $0.0000012 (stale)")).toBeInTheDocument();
  });

  it("does not mark a fresh rate as stale", () => {
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: 0.12, updatedAt: Date.now() }}
        locale="en-US"
      />,
    );

    expect(screen.queryByText(/\(stale\)/)).toBeNull();
    expect(screen.getByRole("tooltip")).toHaveTextContent(/Rate captured/);
  });

  it("honors a custom staleness window", () => {
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: 0.12, updatedAt: Date.now() - 2_000 }}
        fiatRateStaleAfterMs={1_000}
        locale="en-US"
      />,
    );

    expect(screen.getByText("≈ $0.0000012 (stale)")).toBeInTheDocument();
  });

  it("exposes the fiat context through an accessible tooltip", async () => {
    const user = userEvent.setup();
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: 0.12, updatedAt: Date.now() }}
        locale="en-US"
      />,
    );

    const info = screen.getByRole("button", { name: "About fiat fee estimates" });
    const tooltip = screen.getByRole("tooltip");
    expect(info).toHaveAttribute("aria-describedby", tooltip.id);
    expect(screen.getByText("≈ $0.0000012")).toHaveAttribute(
      "aria-describedby",
      tooltip.id,
    );
    expect(tooltip).toHaveTextContent(/1 XLM = \$0\.12/);

    await user.tab();
    expect(screen.getByRole("radio", { name: /Fast \(p95\)/ })).toHaveFocus();
    await user.tab();
    expect(info).toHaveFocus();
    expect(tooltip).toHaveStyle({ position: "absolute" });

    await user.tab();
    expect(tooltip).toHaveStyle({ position: "absolute", width: "1px" });
  });

  it("opens the tooltip on hover and closes it when the pointer leaves", async () => {
    const user = userEvent.setup();
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: 0.12 }}
        locale="en-US"
      />,
    );

    const info = screen.getByRole("button", { name: "About fiat fee estimates" });
    const tooltip = screen.getByRole("tooltip");

    await user.hover(info);
    expect(tooltip).toHaveStyle({ width: "min(18rem, 80vw)" });

    await user.unhover(info);
    expect(tooltip).toHaveStyle({ width: "1px" });
  });

  it("skips fiat estimates for unusable fee values", () => {
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={[
          { tier: "standard", label: "Standard", feeStroops: "not-a-number", estimatedSeconds: 15 },
          { tier: "fast", label: "Fast", feeStroops: "-100", estimatedSeconds: 5 },
          { tier: "urgent", label: "Urgent", feeStroops: "Infinity", estimatedSeconds: 5 },
        ]}
        fiatRate={{ xlmUsdRate: 0.12 }}
      />,
    );

    expect(screen.queryByText(/≈ \$/)).toBeNull();
    expect(screen.getByRole("tooltip")).toHaveTextContent(/1 XLM = \$0\.12/);
  });

  it("keeps fee selection working while fiat estimates are shown", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={onChange}
        options={options}
        fiatRate={{ xlmUsdRate: 0.12 }}
        locale="en-US"
      />,
    );

    await user.click(screen.getByRole("radio", { name: /Urgent \(p99\)/ }));

    expect(onChange).toHaveBeenCalledWith("urgent");
  });
});

describe("FeeSelector invalid locale", () => {
  it("suppresses fiat estimates when the locale cannot be formatted", () => {
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        fiatRate={{ xlmUsdRate: 0.12 }}
        locale="en_US"
      />,
    );

    expect(screen.queryByText(/≈ \$/)).toBeNull();
    expect(screen.getByRole("tooltip")).toHaveTextContent(/unavailable/);
  });
});

describe("FeeSelector explicit XLM rate", () => {
  it("accepts an explicit xlmUsdRate convenience prop", () => {
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        xlmUsdRate={0.12}
        locale="en-US"
      />,
    );

    expect(screen.getByText("≈ $0.0000012")).toBeInTheDocument();
    expect(screen.getByRole("tooltip")).toHaveTextContent(/1 XLM = \$0\.12/);
  });

  it("suppresses fiat estimates for an invalid xlmUsdRate convenience prop", () => {
    render(
      <FeeSelector
        selectedTier="fast"
        onChange={() => {}}
        options={options}
        xlmUsdRate={Number.NaN}
      />,
    );

    expect(screen.queryByText(/≈ \$/)).toBeNull();
    expect(screen.getByRole("tooltip")).toHaveTextContent(/unavailable/);
  });
});
