import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BalanceSparkline } from "./BalanceSparkline";

const series = [
  { date: "2026-12-20", balance: 12.3456 },
  { date: "2026-12-21", balance: 13.5 },
  { date: "2026-12-22", balance: 11.25 },
];

describe("BalanceSparkline point inspection", () => {
  it("shows a formatted crosshair tooltip on pointer hover", () => {
    render(<BalanceSparkline series={series} />);

    fireEvent.mouseEnter(
      screen.getByRole("button", { name: "2026-12-21: 13.5 XLM" })
    );

    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "2026-12-21: 13.5 XLM"
    );
    expect(
      document.querySelector("svg line[stroke-dasharray='3 3']")
    ).toBeInTheDocument();
  });

  it("supports keyboard focus for each data point", () => {
    render(<BalanceSparkline series={series} />);
    const point = screen.getByRole("button", {
      name: "2026-12-20: 12.3456 XLM",
    });

    fireEvent.focus(point);

    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "2026-12-20: 12.3456 XLM"
    );
  });

  it("keeps the focused point selected when the pointer leaves the chart", () => {
    const { container } = render(<BalanceSparkline series={series} />);
    const point = screen.getByRole("button", {
      name: "2026-12-20: 12.3456 XLM",
    });
    const svg = container.querySelector("svg");
    if (!svg) throw new Error("Expected sparkline SVG to render");

    fireEvent.focus(point);
    fireEvent.mouseEnter(
      screen.getByRole("button", { name: "2026-12-21: 13.5 XLM" })
    );
    fireEvent.mouseLeave(svg);

    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "2026-12-20: 12.3456 XLM"
    );
  });
});
