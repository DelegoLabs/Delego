import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import { InteractiveTrackingTimeline, type TrackingCheckpoint } from "./InteractiveTrackingTimeline";

const checkpoints: TrackingCheckpoint[] = [
  {
    title: "Picked up",
    location: "Rotterdam Hub",
    timestamp: new Date("2024-05-01T09:00:00Z"),
    status: "completed",
    notes: "Loaded onto vessel",
  },
  {
    title: "In transit",
    location: "North Sea",
    timestamp: new Date("2024-05-02T09:00:00Z"),
    status: "current",
  },
  {
    title: "Delivered",
    location: "Oslo DC",
    timestamp: new Date("2024-05-03T09:00:00Z"),
    status: "upcoming",
  },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

function milestoneButton(title: string) {
  return screen.getByRole("button", { name: new RegExp(title) });
}

describe("InteractiveTrackingTimeline", () => {
  it("renders every checkpoint with its location and notes", () => {
    render(<InteractiveTrackingTimeline checkpoints={checkpoints} />);

    expect(screen.getByText("Picked up")).toBeInTheDocument();
    expect(screen.getByText("Rotterdam Hub")).toBeInTheDocument();
    expect(screen.getByText("Loaded onto vessel")).toBeInTheDocument();
    expect(screen.getByText("In transit")).toBeInTheDocument();
    expect(screen.getByText("Delivered")).toBeInTheDocument();
    expect(screen.getByText("Oslo DC")).toBeInTheDocument();
  });

  it("computes progress from completed checkpoints", () => {
    render(<InteractiveTrackingTimeline checkpoints={checkpoints} />);

    // 1 of 2 completed segments => 50%
    expect(screen.getByText("50%")).toBeInTheDocument();
  });

  it("reports zero progress and no items when there are no checkpoints", () => {
    render(<InteractiveTrackingTimeline checkpoints={[]} />);

    expect(screen.getByText("0%")).toBeInTheDocument();
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("handles a single completed checkpoint without dividing by zero", () => {
    render(
      <InteractiveTrackingTimeline
        checkpoints={[
          {
            title: "Delivered",
            location: "Oslo DC",
            timestamp: new Date("2024-05-03T09:00:00Z"),
            status: "completed",
          },
        ]}
      />,
    );

    expect(screen.getByText("100%")).toBeInTheDocument();
  });

  it("handles a single upcoming checkpoint as zero progress", () => {
    render(
      <InteractiveTrackingTimeline
        checkpoints={[
          {
            title: "Awaiting pickup",
            location: "Rotterdam Hub",
            timestamp: new Date("2024-05-03T09:00:00Z"),
            status: "upcoming",
          },
        ]}
      />,
    );

    expect(screen.getByText("0%")).toBeInTheDocument();
  });

  it("prefers polled data over the initial checkpoints", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => [
          { ...checkpoints[0], status: "current", notes: undefined },
          { ...checkpoints[1], status: "completed" },
        ],
      }),
    );

    render(<InteractiveTrackingTimeline checkpoints={checkpoints} trackingId="TRK-1" />);

    await waitFor(() => {
      expect(screen.queryByText("Delivered")).not.toBeInTheDocument();
    });
  });

  it("does not poll when no tracking id is provided", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    render(<InteractiveTrackingTimeline checkpoints={checkpoints} />);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("has no accessibility violations", async () => {
    const { container } = render(
      <InteractiveTrackingTimeline checkpoints={checkpoints} carrier="FedEx" trackingNumber="123" />,
    );
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it("expands a milestone to show its details", async () => {
    const user = userEvent.setup();
    render(<InteractiveTrackingTimeline checkpoints={checkpoints} />);

    const button = milestoneButton("Picked up");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Picked up details" })).toBeNull();

    await user.click(button);

    expect(button).toHaveAttribute("aria-expanded", "true");
    const details = screen.getByRole("region", { name: "Picked up details" });
    expect(within(details).getByText("Rotterdam Hub")).toBeInTheDocument();
    expect(within(details).getByText("2024-05-01T09:00:00.000Z")).toBeInTheDocument();
    expect(within(details).getByText(/Raw timestamp:/)).toBeInTheDocument();
  });

  it("collapses an expanded milestone", async () => {
    const user = userEvent.setup();
    render(<InteractiveTrackingTimeline checkpoints={checkpoints} />);

    const button = milestoneButton("In transit");
    await user.click(button);
    expect(screen.getByRole("region", { name: "In transit details" })).toBeInTheDocument();

    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "In transit details" })).toBeNull();
  });

  it("keeps milestone order while expanding a middle milestone", async () => {
    const user = userEvent.setup();
    render(<InteractiveTrackingTimeline checkpoints={checkpoints} />);

    await user.click(milestoneButton("In transit"));

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Picked up");
    expect(items[1]).toHaveTextContent("In transit");
    expect(items[2]).toHaveTextContent("Delivered");
  });

  it("links to the carrier tracking page safely", async () => {
    const user = userEvent.setup();
    render(
      <InteractiveTrackingTimeline
        checkpoints={checkpoints}
        carrier="FedEx"
        trackingNumber="12345"
      />,
    );

    await user.click(milestoneButton("Picked up"));

    const link = screen.getByRole("link", { name: "Track on FedEx" });
    expect(link).toHaveAttribute("href", "https://www.fedex.com/fedextrack/?trknbr=12345");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("prefers a milestone-level carrier override", async () => {
    const user = userEvent.setup();
    render(
      <InteractiveTrackingTimeline
        checkpoints={[
          { ...checkpoints[0], carrier: "DHL", trackingNumber: "DHL-9" },
          checkpoints[1],
        ]}
        carrier="FedEx"
        trackingNumber="12345"
      />,
    );

    await user.click(milestoneButton("Picked up"));

    expect(screen.getByRole("link", { name: "Track on DHL" })).toHaveAttribute(
      "href",
      "https://www.dhl.com/global-en/home/tracking.html?tracking-id=DHL-9",
    );
  });

  it("reports unavailable tracking for an unknown carrier", async () => {
    const user = userEvent.setup();
    render(
      <InteractiveTrackingTimeline
        checkpoints={checkpoints}
        carrier="PostNL"
        trackingNumber="12345"
      />,
    );

    await user.click(milestoneButton("Picked up"));

    expect(screen.getByText("Carrier tracking unavailable")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("omits the carrier row when no carrier context is supplied", async () => {
    const user = userEvent.setup();
    render(<InteractiveTrackingTimeline checkpoints={checkpoints} />);

    await user.click(milestoneButton("Picked up"));

    expect(screen.queryByText("Carrier tracking unavailable")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("expands with the keyboard and supports Enter and Space", async () => {
    const user = userEvent.setup();
    render(<InteractiveTrackingTimeline checkpoints={checkpoints} />);

    await user.tab();
    const first = milestoneButton("Picked up");
    expect(first).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(first).toHaveAttribute("aria-expanded", "true");

    await user.keyboard(" ");
    expect(first).toHaveAttribute("aria-expanded", "false");
  });

  it("renders a raw string timestamp when the polled payload uses strings", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => [
          {
            ...checkpoints[0],
            timestamp: "2024-05-01T09:00:00Z",
          },
        ],
      }),
    );
    const user = userEvent.setup();
    render(<InteractiveTrackingTimeline trackingId="TRK-2" />);

    await waitFor(() => expect(screen.getByText("Picked up")).toBeInTheDocument());
    await user.click(milestoneButton("Picked up"));

    const details = screen.getByRole("region", { name: "Picked up details" });
    expect(within(details).getByText("2024-05-01T09:00:00.000Z")).toBeInTheDocument();
  });

  it("falls back to the raw value for an unparseable timestamp", async () => {
    const user = userEvent.setup();
    render(
      <InteractiveTrackingTimeline
        checkpoints={[
          {
            title: "Picked up",
            location: "Rotterdam Hub",
            timestamp: "not-a-date" as unknown as Date,
            status: "completed",
          },
        ]}
      />,
    );

    await user.click(milestoneButton("Picked up"));

    const details = screen.getByRole("region", { name: "Picked up details" });
    expect(within(details).getByText("not-a-date")).toBeInTheDocument();
  });

  it("styles progress, milestones, and detail panels with theme tokens", async () => {
    const user = userEvent.setup();
    render(<InteractiveTrackingTimeline checkpoints={checkpoints} />);

    const button = milestoneButton("Picked up");
    const title = button.querySelector("span") as HTMLElement;
    expect(title.style.color).toContain("--color-success-text");

    await user.click(button);

    const details = screen.getByRole("region", { name: "Picked up details" });
    expect(details.style.border).toContain("--color-border-subtle");
    expect(details.style.background).toContain("--color-bg-primary");
    expect(details.style.color).toContain("--color-text-secondary");
  });
});
