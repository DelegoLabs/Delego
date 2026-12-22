import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { YieldProjectionCalculator } from "./YieldProjectionCalculator";

describe("YieldProjectionCalculator", () => {
  it("renders the calculator with principal and default APY", () => {
    render(<YieldProjectionCalculator principalAmount={10_000} />);
    expect(
      screen.getByTestId("yield-projection-calculator"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("yield-projection-principal")).toHaveTextContent(
      /\$10,000\.00/,
    );
    expect(screen.getByTestId("yield-projection-apy")).toHaveTextContent("4.50%");
  });

  it("shows net projected earnings for the default 30-day window", () => {
    render(<YieldProjectionCalculator principalAmount={10_000} />);
    const earnings = screen.getByTestId("yield-projection-earnings");
    // 30 days at 4.5% APY on 10k ≈ $37.05 gross, ~$33.34 net after 10% fee
    expect(earnings.textContent).toMatch(/\$\d+\.\d{2}/);
  });

  it("updates projected earnings when the slider moves", () => {
    render(<YieldProjectionCalculator principalAmount={10_000} />);
    const slider = screen.getByTestId("yield-projection-slider");
    fireEvent.change(slider, { target: { value: "90" } });
    expect(screen.getByTestId("yield-projection-days")).toHaveTextContent("90");
    expect(screen.getByTestId("yield-projection-earnings")).toHaveTextContent(
      /\$\d+\.\d{2}/,
    );
  });

  it("supports controlled holdingDays", () => {
    render(
      <YieldProjectionCalculator principalAmount={5_000} holdingDays={90} />,
    );
    expect(screen.getByTestId("yield-projection-days")).toHaveTextContent("90");
  });

  it("calls onHoldingDaysChange when the slider moves", () => {
    const onChange = vi.fn();
    render(
      <YieldProjectionCalculator
        principalAmount={1000}
        onHoldingDaysChange={onChange}
      />,
    );
    fireEvent.change(screen.getByTestId("yield-projection-slider"), {
      target: { value: "60" },
    });
    expect(onChange).toHaveBeenCalledWith(60);
  });

  it("shows the disclaimer tooltip on focus", () => {
    render(<YieldProjectionCalculator principalAmount={1000} />);
    const button = screen.getByRole("button", {
      name: "Yield projection disclaimer",
    });
    fireEvent.focus(button);
    // Tooltip text is present in the DOM (visibility toggled via style)
    expect(
      screen.getByRole("tooltip", { hidden: true }),
    ).toHaveTextContent(/not guaranteed/i);
  });

  it("renders zero earnings for zero principal", () => {
    render(<YieldProjectionCalculator principalAmount={0} />);
    expect(screen.getByTestId("yield-projection-earnings")).toHaveTextContent(
      /\$0\.00/,
    );
  });

  describe("slider range", () => {
    it("has min 7 days and max 90 days", () => {
      render(<YieldProjectionCalculator principalAmount={1000} />);
      const slider = screen.getByTestId("yield-projection-slider");
      expect(slider).toHaveAttribute("min", "7");
      expect(slider).toHaveAttribute("max", "90");
    });

    it("clamps slider input below 7 to 7", () => {
      const onChange = vi.fn();
      render(
        <YieldProjectionCalculator
          principalAmount={1000}
          onHoldingDaysChange={onChange}
        />,
      );
      fireEvent.change(screen.getByTestId("yield-projection-slider"), {
        target: { value: "1" },
      });
      expect(onChange).toHaveBeenCalledWith(7);
    });

    it("clamps slider input above 90 to 90", () => {
      const onChange = vi.fn();
      render(
        <YieldProjectionCalculator
          principalAmount={1000}
          onHoldingDaysChange={onChange}
        />,
      );
      fireEvent.change(screen.getByTestId("yield-projection-slider"), {
        target: { value: "365" },
      });
      expect(onChange).toHaveBeenCalledWith(90);
    });
  });

  describe("APY breakdown tooltip", () => {
    it("renders the breakdown trigger button", () => {
      render(<YieldProjectionCalculator principalAmount={1000} />);
      expect(
        screen.getByTestId("yield-projection-breakdown-trigger"),
      ).toBeInTheDocument();
    });

    it("shows the breakdown tooltip on focus with gross, fee, and net rows", () => {
      render(<YieldProjectionCalculator principalAmount={10_000} holdingDays={30} />);
      const trigger = screen.getByTestId("yield-projection-breakdown-trigger");
      fireEvent.focus(trigger);

      const tooltip = screen.getByTestId("yield-projection-breakdown-tooltip");
      expect(tooltip).toBeInTheDocument();

      // All three rows must be present
      expect(screen.getByTestId("yield-projection-gross")).toBeInTheDocument();
      expect(screen.getByTestId("yield-projection-fee")).toBeInTheDocument();
      expect(screen.getByTestId("yield-projection-net")).toBeInTheDocument();
    });

    it("gross yield is greater than net yield", () => {
      render(<YieldProjectionCalculator principalAmount={10_000} holdingDays={90} />);
      const trigger = screen.getByTestId("yield-projection-breakdown-trigger");
      fireEvent.focus(trigger);

      const grossText = screen.getByTestId("yield-projection-gross").textContent ?? "";
      const netText = screen.getByTestId("yield-projection-net").textContent ?? "";

      const grossVal = parseFloat(grossText.replace(/[^0-9.]/g, ""));
      const netVal = parseFloat(netText.replace(/[^0-9.]/g, ""));

      expect(grossVal).toBeGreaterThan(netVal);
    });

    it("shows protocol fee with a negative sign", () => {
      render(<YieldProjectionCalculator principalAmount={10_000} holdingDays={90} />);
      const trigger = screen.getByTestId("yield-projection-breakdown-trigger");
      fireEvent.focus(trigger);

      expect(screen.getByTestId("yield-projection-fee").textContent).toMatch(/−/);
    });

    it("shows zero fee when principal is zero", () => {
      render(<YieldProjectionCalculator principalAmount={0} holdingDays={30} />);
      const trigger = screen.getByTestId("yield-projection-breakdown-trigger");
      fireEvent.focus(trigger);
      expect(screen.getByTestId("yield-projection-fee")).toHaveTextContent("$0.00");
    });

    it("breakdown tooltip has accessible label", () => {
      render(<YieldProjectionCalculator principalAmount={1000} />);
      expect(
        screen.getByRole("button", { name: "APY breakdown" }),
      ).toBeInTheDocument();
    });
  });
});
