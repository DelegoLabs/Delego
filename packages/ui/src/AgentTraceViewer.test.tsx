import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import {
  AgentTraceViewer,
  classifyAgentStep,
  type AgentThoughtStep,
} from "./AgentTraceViewer.js";

const mockSteps: AgentThoughtStep[] = [
  {
    stepId: "step-1",
    description: "Searching catalog...",
    status: "completed",
    timestamp: 1000,
    logs: ["Found 5 items", "Filtered to 2 items"],
  },
  {
    stepId: "step-2",
    description: "Validating budget...",
    status: "running",
    timestamp: 2000,
    logs: ["Checking available funds..."],
  },
];

const filteredSteps: AgentThoughtStep[] = [
  {
    stepId: "policy-1",
    description: "Checking delegation policy",
    status: "completed",
    timestamp: 1000,
    type: "policy",
  },
  {
    stepId: "tool-1",
    description: "Searching catalog",
    status: "completed",
    timestamp: 2000,
    type: "tool",
    logs: ["Found 5 items"],
  },
  {
    stepId: "tool-2",
    description: "Calling payment endpoint",
    status: "failed",
    timestamp: 3000,
    logs: ["Payment provider timed out"],
  },
  {
    stepId: "thought-1",
    description: "Weighing the options",
    status: "completed",
    timestamp: 4000,
    type: "thought",
  },
  {
    stepId: "policy-2",
    description: "Spend limit is within budget",
    status: "completed",
    timestamp: 5000,
  },
];

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");

afterEach(() => {
  vi.restoreAllMocks();
  if (originalClipboard) {
    Object.defineProperty(navigator, "clipboard", originalClipboard);
  } else {
    Object.defineProperty(navigator, "clipboard", {
      value: undefined,
      configurable: true,
    });
  }
});

function stubClipboard(writeText: unknown) {
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
}

describe("AgentTraceViewer", () => {
  it("has no accessibility violations", async () => {
    const { container } = render(<AgentTraceViewer steps={mockSteps} />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it("has no accessibility violations while filtered", async () => {
    const { container } = render(<AgentTraceViewer steps={filteredSteps} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Policy" }));
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it("renders steps in order", () => {
    render(<AgentTraceViewer steps={mockSteps} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("1. Searching catalog...");
    expect(items[1]).toHaveTextContent("2. Validating budget...");
  });

  it("shows appropriate status labels", () => {
    render(<AgentTraceViewer steps={mockSteps} />);
    expect(screen.getByText("Completed")).toBeDefined();
    expect(screen.getByText("Thinking...")).toBeDefined();
  });

  it("expands to show tool invocation logs", async () => {
    const user = userEvent.setup();
    render(<AgentTraceViewer steps={mockSteps} />);
    expect(screen.getByText("Checking available funds...")).toBeDefined();
    expect(screen.queryByText("Found 5 items")).toBeNull();

    await user.click(screen.getByText("1. Searching catalog..."));

    expect(screen.getByText("Found 5 items")).toBeDefined();
    expect(screen.getByText("Filtered to 2 items")).toBeDefined();
  });

  it("collapses an expanded step on click", async () => {
    const user = userEvent.setup();
    render(<AgentTraceViewer steps={mockSteps} />);
    expect(screen.getByText("Checking available funds...")).toBeDefined();

    await user.click(screen.getByText("2. Validating budget..."));

    expect(screen.queryByText("Checking available funds...")).toBeNull();
  });

  it("classifies explicit, logged, policy, and thought steps", () => {
    expect(
      classifyAgentStep({
        stepId: "a",
        description: "Any description",
        status: "completed",
        timestamp: 1,
        type: "policy",
      }),
    ).toBe("policy");
    expect(
      classifyAgentStep({
        stepId: "b",
        description: "Any description",
        status: "completed",
        timestamp: 1,
        logs: ["tool log"],
      }),
    ).toBe("tool");
    expect(
      classifyAgentStep({
        stepId: "c",
        description: "Checking the spend limit",
        status: "completed",
        timestamp: 1,
      }),
    ).toBe("policy");
    expect(
      classifyAgentStep({
        stepId: "d",
        description: "Comparing two candidates",
        status: "completed",
        timestamp: 1,
      }),
    ).toBe("thought");
    expect(
      classifyAgentStep({
        stepId: "e",
        description: "Tool: fetching price quotes",
        status: "completed",
        timestamp: 1,
      }),
    ).toBe("tool");
  });

  it("marks the active filter with aria-pressed", async () => {
    const user = userEvent.setup();
    render(<AgentTraceViewer steps={filteredSteps} />);

    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Policy" })).toHaveAttribute("aria-pressed", "false");

    await user.click(screen.getByRole("button", { name: "Policy" }));

    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Policy" })).toHaveAttribute("aria-pressed", "true");
  });

  it("filters to policy steps only", async () => {
    const user = userEvent.setup();
    render(<AgentTraceViewer steps={filteredSteps} />);

    await user.click(screen.getByRole("button", { name: "Policy" }));

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("1. Checking delegation policy");
    expect(items[1]).toHaveTextContent("5. Spend limit is within budget");
    expect(screen.queryByText("Searching catalog")).toBeNull();
  });

  it("filters to tool steps, including steps inferred from logs", async () => {
    const user = userEvent.setup();
    render(<AgentTraceViewer steps={filteredSteps} />);

    await user.click(screen.getByRole("button", { name: "Tools" }));

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("2. Searching catalog");
    expect(items[1]).toHaveTextContent("3. Calling payment endpoint");
  });

  it("filters to failed steps for the Errors pill", async () => {
    const user = userEvent.setup();
    render(<AgentTraceViewer steps={filteredSteps} />);

    await user.click(screen.getByRole("button", { name: "Errors" }));

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("3. Calling payment endpoint");
    expect(screen.getByText("Failed")).toBeDefined();
  });

  it("restores the complete trace when All is selected", async () => {
    const user = userEvent.setup();
    render(<AgentTraceViewer steps={filteredSteps} />);

    await user.click(screen.getByRole("button", { name: "Policy" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });

  it("shows an empty message when a filter has no matches", async () => {
    const user = userEvent.setup();
    render(
      <AgentTraceViewer
        steps={[
          {
            stepId: "completed",
            description: "Finished",
            status: "completed",
            timestamp: 1,
            type: "thought",
          },
        ]}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Errors" }));
    expect(screen.getByText("No failed steps in this trace.")).toBeDefined();
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Tools" }));
    expect(screen.getByText("No tool steps in this trace.")).toBeDefined();

    await user.click(screen.getByRole("button", { name: "Policy" }));
    expect(screen.getByText("No policy steps in this trace.")).toBeDefined();
  });

  it("shows an empty message for an empty trace", () => {
    render(<AgentTraceViewer steps={[]} />);
    expect(screen.getByText("No trace steps to display.")).toBeDefined();
  });

  it("activates filters with the keyboard", async () => {
    const user = userEvent.setup();
    render(<AgentTraceViewer steps={filteredSteps} />);

    screen.getByRole("button", { name: "Policy" }).focus();
    await user.keyboard("{Enter}");

    expect(screen.getByRole("button", { name: "Policy" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("copies the complete trace as readable JSON", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    render(<AgentTraceViewer steps={filteredSteps} />);

    await user.click(screen.getByRole("button", { name: "Policy" }));
    await user.click(screen.getByRole("button", { name: "Copy Trace JSON" }));

    expect(writeText).toHaveBeenCalledTimes(1);
    const payload = writeText.mock.calls[0][0] as string;
    expect(JSON.parse(payload)).toEqual(filteredSteps);
    expect(payload).toContain('\n  {\n    "stepId": "policy-1"');
    expect(screen.getByText("Trace JSON copied to clipboard.")).toBeDefined();
  });

  it("reports a failed copy without losing the trace", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    stubClipboard(writeText);
    render(<AgentTraceViewer steps={mockSteps} />);

    await user.click(screen.getByRole("button", { name: "Copy Trace JSON" }));

    expect(screen.getByText(/Could not copy trace JSON/)).toBeDefined();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("reports a failed copy when the clipboard API is missing", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    render(<AgentTraceViewer steps={mockSteps} />);

    await user.click(screen.getByRole("button", { name: "Copy Trace JSON" }));

    expect(screen.getByText(/Could not copy trace JSON/)).toBeDefined();
  });

  it("reports a failed copy when writeText is not callable", async () => {
    const user = userEvent.setup();
    stubClipboard(null);
    render(<AgentTraceViewer steps={mockSteps} />);

    await user.click(screen.getByRole("button", { name: "Copy Trace JSON" }));

    expect(screen.getByText(/Could not copy trace JSON/)).toBeDefined();
  });
});
