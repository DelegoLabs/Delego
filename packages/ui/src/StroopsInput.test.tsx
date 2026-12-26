import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { DEFAULT_STROOPS_INPUT_PRESETS, StroopsInput } from "./StroopsInput.js";

describe("StroopsInput", () => {
  it("has no accessibility violations", async () => {
    const { container } = render(
      <StroopsInput value={10_000_000n} currencySymbol="XLM" />
    );
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it("has no accessibility violations with error state", async () => {
    const { container } = render(
      <StroopsInput value={10_000_000n} error="Amount exceeds limit" />
    );
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it("displays XLM value when stroops provided", () => {
    const { container } = render(<StroopsInput value={10_000_000n} />);
    const input = container.querySelector("input");
    expect(input?.value).toBe("1");
  });

  it("displays currency symbol", () => {
    const { container } = render(<StroopsInput value={10_000_000n} />);
    const symbol = container.querySelector("div:last-child");
    expect(symbol?.textContent).toBe("XLM");
  });

  it("displays custom currency symbol", () => {
    const { container } = render(
      <StroopsInput value={10_000_000n} currencySymbol="USDC" />,
    );
    const symbol = container.querySelector("div:last-child");
    expect(symbol?.textContent).toBe("USDC");
  });

  it("handles empty initial value", () => {
    const { container } = render(<StroopsInput />);
    const input = container.querySelector("input");
    expect(input?.value).toBe("");
  });

  it("emits stroops when user types", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();
    const { container } = render(<StroopsInput onChange={handleChange} />);

    const input = container.querySelector("input") as HTMLInputElement;
    await user.type(input, "5.5");

    // Should have called onChange with 55000000 stroops (5.5 * 10000000)
    expect(handleChange).toHaveBeenLastCalledWith(55_000_000n);
  });

  it("converts 1 XLM to 10 million stroops", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();
    const { container } = render(<StroopsInput onChange={handleChange} />);

    const input = container.querySelector("input") as HTMLInputElement;
    await user.type(input, "1");

    expect(handleChange).toHaveBeenLastCalledWith(10_000_000n);
  });

  it("limits decimal places to specified decimals", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();
    const { container } = render(
      <StroopsInput onChange={handleChange} decimals={2} />,
    );

    const input = container.querySelector("input") as HTMLInputElement;
    await user.type(input, "5.123");

    // Only first 2 decimal places accepted
    expect(input?.value).toBe("5.12");
  });

  it("handles single decimal point", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();
    const { container } = render(<StroopsInput onChange={handleChange} />);

    const input = container.querySelector("input") as HTMLInputElement;
    await user.type(input, ".");

    expect(handleChange).toHaveBeenCalledWith(0n);
  });

  it("is disabled when disabled prop set", () => {
    const { container } = render(<StroopsInput disabled />);
    const input = container.querySelector("input");
    expect(input?.disabled).toBe(true);
  });

  it("displays error message", () => {
    const { container } = render(<StroopsInput error="Amount exceeds limit" />);
    const errorDiv = container.querySelector('[role="alert"]');
    expect(errorDiv?.textContent).toBe("Amount exceeds limit");
  });

  it("sets aria-invalid when error exists", () => {
    const { container } = render(<StroopsInput error="Invalid amount" />);
    const input = container.querySelector("input");
    expect(input?.getAttribute("aria-invalid")).toBe("true");
  });

  it("has accessible label for currency", () => {
    const { container } = render(<StroopsInput />);
    const input = container.querySelector("input");
    expect(input?.getAttribute("aria-label")).toBe("Amount in XLM");
  });

  it("spreads additional props to input", () => {
    const { container } = render(
      <StroopsInput data-testid="stroops-field" placeholder="Enter amount" />,
    );
    const input = container.querySelector("input");
    expect(input?.getAttribute("data-testid")).toBe("stroops-field");
    expect(input?.getAttribute("placeholder")).toBe("Enter amount");
  });

  it("sets input mode to decimal for mobile", () => {
    const { container } = render(<StroopsInput />);
    const input = container.querySelector("input");
    expect(input?.getAttribute("inputMode")).toBe("decimal");
  });

  it("displays zero for zero stroops", () => {
    const { container } = render(<StroopsInput value={0n} />);
    const input = container.querySelector("input");
    expect(input?.value).toBe("0");
  });

  it("converts large XLM amounts correctly", () => {
    const { container } = render(<StroopsInput value={1_000_000_000_000n} />);
    const input = container.querySelector("input");
    expect(input?.value).toBe("100000");
  });

  it("reformats the display value to the canonical form on blur", async () => {
    const user = userEvent.setup();
    const { container } = render(<StroopsInput />);

    const input = container.querySelector("input") as HTMLInputElement;
    await user.type(input, "5.100");
    await user.tab();

    expect(input.value).toBe("5.1");
  });

  it("calls the caller's onBlur handler when provided", async () => {
    const user = userEvent.setup();
    const handleBlur = vi.fn();
    const { container } = render(
      <StroopsInput value={10_000_000n} onBlur={handleBlur} />,
    );

    const input = container.querySelector("input") as HTMLInputElement;
    await user.click(input);
    await user.tab();

    expect(handleBlur).toHaveBeenCalledTimes(1);
  });

  it("does not reformat on blur when the field is empty", async () => {
    const user = userEvent.setup();
    const { container } = render(<StroopsInput />);

    const input = container.querySelector("input") as HTMLInputElement;
    await user.click(input);
    await user.tab();

    expect(input.value).toBe("");
  });

  it("shows the raw stroops helper text when showStroopsHint is set", () => {
    const { container } = render(
      <StroopsInput value={1_500_000n} showStroopsHint />,
    );

    expect(container.textContent).toContain("1,500,000 stroops");
  });

  it("hides the stroops helper text when there is an error", () => {
    const { container } = render(
      <StroopsInput
        value={1_500_000n}
        showStroopsHint
        error="Amount exceeds limit"
      />,
    );

    expect(container.textContent).not.toContain("stroops");
  });

  it("does not show the stroops helper text by default", () => {
    const { container } = render(<StroopsInput value={1_500_000n} />);
    expect(container.textContent).not.toContain("stroops");
  });

  it("rejects non-numeric characters and leaves the value unchanged", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();
    const { container } = render(<StroopsInput onChange={handleChange} />);

    const input = container.querySelector("input") as HTMLInputElement;
    await user.type(input, "5");
    handleChange.mockClear();
    await user.type(input, "a");

    expect(input.value).toBe("5");
    expect(handleChange).not.toHaveBeenCalled();
  });
});


describe("StroopsInput quick amounts and units", () => {
  it("exports the default quick-amount presets", () => {
    expect(DEFAULT_STROOPS_INPUT_PRESETS).toEqual([10, 50, 100]);
  });

  it("has no accessibility violations with presets and the unit toggle", async () => {
    const { container } = render(
      <StroopsInput
        presets={[10, 50, 100]}
        maxBalanceStroops={250_000_000n}
        showUnitToggle
      />,
    );
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it("renders accessible quick-fill chips for 10, 50, 100, and Max", () => {
    render(<StroopsInput presets={[10, 50, 100]} maxBalanceStroops={250_000_000n} />);

    expect(screen.getByRole("group", { name: "Quick amounts" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "10" })).toHaveTextContent("10");
    expect(screen.getByRole("button", { name: "50" })).toHaveTextContent("50");
    expect(screen.getByRole("button", { name: "100" })).toHaveTextContent("100");
    expect(screen.getByRole("button", { name: "Max" })).toHaveTextContent("Max");
  });

  it("fills the input from a preset", async () => {
    const user = userEvent.setup();
    const { container } = render(<StroopsInput presets={[10, 50, 100]} />);
    const input = container.querySelector("input") as HTMLInputElement;

    await user.click(screen.getByRole("button", { name: "50" }));

    expect(input.value).toBe("50");
  });

  it("emits stroops when a preset is chosen", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StroopsInput presets={[10, 50, 100]} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: "100" }));

    expect(onChange).toHaveBeenLastCalledWith(1_000_000_000n);
  });

  it("uses maxBalanceStroops for the Max chip", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <StroopsInput presets={[10]} maxBalanceStroops={250_000_000n} onChange={onChange} />,
    );
    const input = container.querySelector("input") as HTMLInputElement;

    await user.click(screen.getByRole("button", { name: "Max" }));

    expect(onChange).toHaveBeenLastCalledWith(250_000_000n);
    expect(input.value).toBe("25");
  });

  it("accepts a zero maximum balance", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<StroopsInput maxBalanceStroops={0n} onChange={onChange} />);

    const max = screen.getByRole("button", { name: "Max" });
    expect(max).toBeEnabled();
    await user.click(max);

    expect(onChange).toHaveBeenLastCalledWith(0n);
  });

  it("omits the Max chip when no maximum is supplied", () => {
    render(<StroopsInput presets={[10]} />);
    expect(screen.queryByRole("button", { name: "Max" })).toBeNull();
  });

  it("disables Max for a negative or non-bigint maximum balance", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <StroopsInput maxBalanceStroops={-1n} onChange={onChange} />,
    );

    const max = screen.getByRole("button", { name: "Max" });
    expect(max).toBeDisabled();
    await user.click(max);
    expect(onChange).not.toHaveBeenCalled();

    rerender(
      <StroopsInput maxBalanceStroops={5 as unknown as bigint} onChange={onChange} />,
    );
    expect(screen.getByRole("button", { name: "Max" })).toBeDisabled();
  });

  it("filters out invalid presets", () => {
    render(<StroopsInput presets={[NaN, -5, Infinity, 10]} />);

    expect(screen.getByRole("button", { name: "10" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "-5" })).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("does not render the quick-amount group without presets or a maximum", () => {
    render(<StroopsInput />);
    expect(screen.queryByRole("group", { name: "Quick amounts" })).toBeNull();
  });

  it("switches between asset units and raw stroops", async () => {
    const user = userEvent.setup();
    const { container } = render(<StroopsInput value={12_345_678n} showUnitToggle />);
    const input = container.querySelector("input") as HTMLInputElement;

    expect(input.value).toBe("1.2345678");
    expect(input.getAttribute("aria-label")).toBe("Amount in XLM");
    expect(screen.getByRole("button", { name: "XLM" })).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "stroops" }));

    expect(input.value).toBe("12345678");
    expect(input.getAttribute("aria-label")).toBe("Amount in stroops");
    expect(input.getAttribute("inputMode")).toBe("numeric");
    expect(screen.getByRole("button", { name: "stroops" })).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "XLM" }));

    expect(input.value).toBe("1.2345678");
    expect(input.getAttribute("aria-label")).toBe("Amount in XLM");
  });

  it("preserves an uncontrolled amount when the unit changes", async () => {
    const user = userEvent.setup();
    const { container } = render(<StroopsInput showUnitToggle />);
    const input = container.querySelector("input") as HTMLInputElement;

    await user.type(input, "1.5");
    expect(input.value).toBe("1.5");

    await user.click(screen.getByRole("button", { name: "stroops" }));
    expect(input.value).toBe("15000000");

    await user.click(screen.getByRole("button", { name: "XLM" }));
    expect(input.value).toBe("1.5");
  });

  it("leaves an empty uncontrolled amount empty when the unit changes", async () => {
    const user = userEvent.setup();
    const { container } = render(<StroopsInput showUnitToggle />);
    const input = container.querySelector("input") as HTMLInputElement;

    await user.click(screen.getByRole("button", { name: "stroops" }));

    expect(input.value).toBe("");
  });

  it("emits raw stroops while typing in the stroops unit", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<StroopsInput showUnitToggle onChange={onChange} />);
    const input = container.querySelector("input") as HTMLInputElement;

    await user.click(screen.getByRole("button", { name: "stroops" }));
    await user.type(input, "25000000");

    expect(input.value).toBe("25000000");
    expect(onChange).toHaveBeenLastCalledWith(25_000_000n);
  });

  it("rejects non-numeric input in the stroops unit", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<StroopsInput showUnitToggle onChange={onChange} />);
    const input = container.querySelector("input") as HTMLInputElement;

    await user.click(screen.getByRole("button", { name: "stroops" }));
    await user.type(input, "12");
    onChange.mockClear();
    await user.type(input, "a");

    expect(input.value).toBe("12");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("converts presets and Max into the active stroops unit", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <StroopsInput
        presets={[10]}
        maxBalanceStroops={20_000_000n}
        showUnitToggle
        onChange={onChange}
      />,
    );
    const input = container.querySelector("input") as HTMLInputElement;

    await user.click(screen.getByRole("button", { name: "stroops" }));
    await user.click(screen.getByRole("button", { name: "10" }));
    expect(input.value).toBe("100000000");

    await user.click(screen.getByRole("button", { name: "Max" }));
    expect(input.value).toBe("20000000");
    expect(onChange).toHaveBeenLastCalledWith(20_000_000n);
  });

  it("keeps large stroops values exact without floating-point loss", () => {
    const { container } = render(
      <StroopsInput value={10_000_000_000_000_001n} showUnitToggle />,
    );
    const input = container.querySelector("input") as HTMLInputElement;

    expect(input.value).toBe("1000000000.0000001");
  });

  it("renders negative controlled values", () => {
    const { container } = render(<StroopsInput value={-10_000_000n} />);
    const input = container.querySelector("input") as HTMLInputElement;
    expect(input.value).toBe("-1");
  });

  it("converts fractional presets without floating-point drift", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <StroopsInput presets={[0.1, 2.5]} decimals={2} onChange={onChange} />,
    );
    const input = container.querySelector("input") as HTMLInputElement;

    await user.click(screen.getByRole("button", { name: "0.1" }));
    expect(onChange).toHaveBeenLastCalledWith(10n);
    expect(input.value).toBe("0.1");

    await user.click(screen.getByRole("button", { name: "2.5" }));
    expect(onChange).toHaveBeenLastCalledWith(250n);
    expect(input.value).toBe("2.5");
  });

  it("supports a controlled unit and reports unit changes", async () => {
    const user = userEvent.setup();
    const onUnitChange = vi.fn();
    const { container, rerender } = render(
      <StroopsInput
        value={10_000_000n}
        unit="asset"
        showUnitToggle
        onUnitChange={onUnitChange}
      />,
    );
    const input = container.querySelector("input") as HTMLInputElement;

    await user.click(screen.getByRole("button", { name: "stroops" }));

    expect(onUnitChange).toHaveBeenCalledWith("stroops");
    expect(input.value).toBe("1");

    rerender(
      <StroopsInput
        value={10_000_000n}
        unit="stroops"
        showUnitToggle
        onUnitChange={onUnitChange}
      />,
    );

    expect(input.value).toBe("10000000");
  });

  it("does not report a unit change when the active unit is reselected", async () => {
    const user = userEvent.setup();
    const onUnitChange = vi.fn();
    render(<StroopsInput value={10_000_000n} showUnitToggle onUnitChange={onUnitChange} />);

    await user.click(screen.getByRole("button", { name: "XLM" }));

    expect(onUnitChange).not.toHaveBeenCalled();
  });

  it("uses the custom currency symbol for the unit toggle and preset labels", () => {
    render(
      <StroopsInput
        currencySymbol="USDC"
        decimals={6}
        presets={[10]}
        showUnitToggle
      />,
    );

    expect(screen.getByRole("button", { name: "USDC" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "10" })).toHaveAttribute("title", "Set amount to 10 USDC");
  });

  it("disables the unit toggle and quick amounts when the input is disabled", () => {
    render(
      <StroopsInput
        disabled
        presets={[10]}
        maxBalanceStroops={10_000_000n}
        showUnitToggle
      />,
    );

    expect(screen.getByRole("button", { name: "XLM" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "stroops" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "10" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Max" })).toBeDisabled();
  });

  it("shows the raw stroops hint while editing in the stroops unit", async () => {
    const user = userEvent.setup();
    const { container } = render(<StroopsInput showUnitToggle showStroopsHint />);
    const input = container.querySelector("input") as HTMLInputElement;

    await user.click(screen.getByRole("button", { name: "stroops" }));
    await user.type(input, "1500000");

    expect(container.textContent).toContain("1,500,000 stroops");
  });

  it("activates a preset with the keyboard", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<StroopsInput presets={[10]} onChange={onChange} />);
    const input = container.querySelector("input") as HTMLInputElement;

    screen.getByRole("button", { name: "10" }).focus();
    await user.keyboard("{Enter}");

    expect(onChange).toHaveBeenLastCalledWith(100_000_000n);
    expect(input.value).toBe("10");
  });
});

describe("StroopsInput stroops-unit clearing", () => {
  it("emits zero and clears the value when the stroops input is emptied", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<StroopsInput showUnitToggle onChange={onChange} />);
    const input = container.querySelector("input") as HTMLInputElement;

    await user.click(screen.getByRole("button", { name: "stroops" }));
    await user.type(input, "12");
    onChange.mockClear();
    await user.clear(input);

    expect(input.value).toBe("");
    expect(onChange).toHaveBeenLastCalledWith(0n);
  });
});

describe("StroopsInput theme-aware colors", () => {
  it("styles unit toggles, quick amounts, and errors with CSS custom properties", () => {
    render(
      <StroopsInput
        error="Amount exceeds limit"
        presets={[10]}
        maxBalanceStroops={10_000_000n}
        showUnitToggle
      />,
    );

    const assetToggle = screen.getByRole("button", { name: "XLM" });
    expect(assetToggle.style.background).toContain("--color-accent");
    expect(assetToggle.style.color).toContain("--color-accent-contrast");

    const preset = screen.getByRole("button", { name: "10" });
    expect(preset.style.border).toContain("--color-border");
    expect(preset.style.background).toContain("--color-bg-card");
    expect(preset.style.color).toContain("--color-text-secondary");

    const alert = screen.getByRole("alert");
    expect(alert.style.color).toContain("--color-error-text");
  });
});
