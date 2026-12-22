import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { EmptyState } from "./EmptyState.js";
import { OrdersIcon } from "./Icon.js";

describe("EmptyState", () => {
  it("renders the title, description, and a decorative icon", () => {
    const { container } = render(
      <EmptyState
        icon={<OrdersIcon size={28} />}
        title="No orders yet"
        description="Orders will appear here."
      />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "No orders yet" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Orders will appear here.")).toBeInTheDocument();
    const iconWrapper = container.querySelector('[aria-hidden="true"]');
    expect(iconWrapper?.querySelector("svg")).toBeInTheDocument();
  });

  it("renders without an icon, description, or actions", () => {
    render(<EmptyState title="Nothing here" />);

    expect(screen.getByTestId("empty-state")).toBeInTheDocument();
    expect(
      screen.queryByRole("button"),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("renders button actions and calls their handlers", () => {
    const onPrimary = vi.fn();
    const onSecondary = vi.fn();
    render(
      <EmptyState
        title="No results"
        primaryAction={{ label: "Try again", onClick: onPrimary }}
        secondaryAction={{
          label: "Clear filters",
          onClick: onSecondary,
          variant: "ghost",
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));

    expect(onPrimary).toHaveBeenCalledOnce();
    expect(onSecondary).toHaveBeenCalledOnce();
  });

  it("renders link actions when href is provided", () => {
    const onClick = vi.fn();
    render(
      <EmptyState
        title="No escrows"
        primaryAction={{ label: "Browse the store", href: "/store", onClick }}
        secondaryAction={{ label: "View orders", href: "/orders" }}
      />,
    );

    const primary = screen.getByRole("link", { name: "Browse the store" });
    expect(primary).toHaveAttribute("href", "/store");
    fireEvent.click(primary);
    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.getByRole("link", { name: "View orders" })).toHaveAttribute(
      "href",
      "/orders",
    );
  });

  it("supports custom style and passes through extra props", () => {
    render(
      <EmptyState
        title="Empty"
        className="custom-empty"
        style={{ marginTop: "2rem" }}
        data-extra="value"
      />,
    );

    const root = screen.getByTestId("empty-state");
    expect(root).toHaveClass("custom-empty");
    expect(root).toHaveStyle({ marginTop: "2rem" });
    expect(root).toHaveAttribute("data-extra", "value");
  });

  it("has no accessibility violations", async () => {
    const { container } = render(
      <EmptyState
        icon={<OrdersIcon size={28} />}
        title="All caught up"
        description="No orders are waiting for review."
        primaryAction={{ label: "View orders", href: "/orders" }}
        secondaryAction={{ label: "Check again", onClick: () => {} }}
      />,
    );

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
