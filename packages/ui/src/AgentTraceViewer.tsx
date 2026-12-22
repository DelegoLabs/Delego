import { useId, useState } from "react";

/** Broad classification used by the trace filter pills. */
export type AgentStepType = "policy" | "tool" | "thought";

export interface AgentThoughtStep {
  stepId: string;
  description: string;
  status: "running" | "completed" | "failed";
  timestamp: number;
  logs?: string[];
  /**
   * Optional classification for the step filters. When omitted, the viewer
   * infers the type from the step's logs and description so existing traces
   * keep working unchanged.
   */
  type?: AgentStepType;
}

export type AgentTraceFilter = "all" | "policy" | "tools" | "errors";

export interface AgentTraceViewerProps {
  steps: AgentThoughtStep[];
  /** When true, a running step's pulsing indicator animates. */
  isLive?: boolean;
}

const STATUS_STYLE: Record<AgentThoughtStep["status"], { color: string; label: string }> = {
  running: { color: "#2563eb", label: "Thinking..." },
  completed: { color: "#16a34a", label: "Completed" },
  failed: { color: "#dc2626", label: "Failed" },
};

const FILTERS: readonly { id: AgentTraceFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "policy", label: "Policy" },
  { id: "tools", label: "Tools" },
  { id: "errors", label: "Errors" },
];

const POLICY_PATTERN =
  /\b(polic(?:y|ies)|limit|budget|approv\w*|permission|guardrail|allowance|spend)\b/i;
const TOOL_PATTERN =
  /\b(tools?|search\w*|fetch\w*|call\w*|query\w*|invok\w*|api|requests?|endpoints?|http)\b/i;

/**
 * Classifies a step for the filter pills. Explicit `type` wins; otherwise a
 * step with tool logs is a tool step, a policy-sounding description is a
 * policy step, and everything else is an internal thought.
 */
export function classifyAgentStep(step: AgentThoughtStep): AgentStepType {
  if (step.type) return step.type;
  if (step.logs && step.logs.length > 0) return "tool";
  if (POLICY_PATTERN.test(step.description)) return "policy";
  if (TOOL_PATTERN.test(step.description)) return "tool";
  return "thought";
}

/** Returns the original step index alongside each step so numbering survives filtering. */
function selectSteps(
  steps: AgentThoughtStep[],
  filter: AgentTraceFilter
): { step: AgentThoughtStep; index: number }[] {
  return steps
    .map((step, index) => ({ step, index }))
    .filter(({ step }) => {
      if (filter === "all") return true;
      if (filter === "errors") return step.status === "failed";
      return classifyAgentStep(step) === (filter === "tools" ? "tool" : filter);
    });
}

const EMPTY_MESSAGE: Record<AgentTraceFilter, string> = {
  all: "No trace steps to display.",
  policy: "No policy steps in this trace.",
  tools: "No tool steps in this trace.",
  errors: "No failed steps in this trace.",
};

/** Accordion-style visualizer for an agent's step-by-step execution trace. */
export function AgentTraceViewer({ steps, isLive = true }: AgentTraceViewerProps) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(
    steps.findIndex((s) => s.status === "running" || s.status === "failed")
  );
  const [filter, setFilter] = useState<AgentTraceFilter>("all");
  const [copyStatus, setCopyStatus] = useState<"idle" | "success" | "error">("idle");
  const traceId = useId();

  const visibleSteps = selectSteps(steps, filter);

  async function copyTrace() {
    try {
      const json = JSON.stringify(steps, null, 2);
      if (!json) throw new Error("Trace could not be serialized");
      const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard;
      if (!clipboard || typeof clipboard.writeText !== "function") {
        throw new Error("Clipboard unavailable");
      }
      await clipboard.writeText(json);
      setCopyStatus("success");
    } catch {
      setCopyStatus("error");
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.5rem",
          flexWrap: "wrap",
        }}
      >
        <div role="group" aria-label="Filter trace steps" style={{ display: "flex", gap: "0.25rem" }}>
          {FILTERS.map(({ id, label }) => {
            const active = filter === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(id)}
                style={{
                  padding: "0.25rem 0.625rem",
                  borderRadius: "9999px",
                  border: `1px solid ${active ? "#2563eb" : "#d1d5db"}`,
                  background: active ? "#2563eb" : "#fff",
                  color: active ? "#fff" : "#374151",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={copyTrace}
          style={{
            padding: "0.25rem 0.625rem",
            borderRadius: "0.375rem",
            border: "1px solid #d1d5db",
            background: "#fff",
            color: "#111827",
            fontSize: "0.75rem",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Copy Trace JSON
        </button>
      </div>

      <div role="status" aria-live="polite" style={{ fontSize: "0.75rem", minHeight: "1rem" }}>
        {copyStatus === "success" && "Trace JSON copied to clipboard."}
        {copyStatus === "error" && "Could not copy trace JSON. Check clipboard permissions and try again."}
      </div>

      {visibleSteps.length === 0 ? (
        <p role="status" style={{ margin: 0, fontSize: "0.8125rem", color: "#6b7280" }}>
          {EMPTY_MESSAGE[filter]}
        </p>
      ) : (
        <div
          id={traceId}
          role="list"
          aria-label="Agent thought trace"
          style={{ display: "flex", flexDirection: "column", gap: "0.375rem" }}
        >
          {visibleSteps.map(({ step, index }) => {
            const { color, label } = STATUS_STYLE[step.status];
            const expanded = expandedIndex === index;
            const isFailed = step.status === "failed";

            return (
              <div
                key={step.stepId}
                role="listitem"
                style={{
                  border: `1px solid ${isFailed ? "#fecaca" : "#e5e7eb"}`,
                  borderRadius: "0.5rem",
                  background: isFailed ? "#fef2f2" : "#fff",
                  overflow: "hidden",
                }}
              >
                <button
                  type="button"
                  onClick={() => setExpandedIndex(expanded ? null : index)}
                  aria-expanded={expanded}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    padding: "0.625rem 0.75rem",
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      display: "inline-block",
                      width: 8,
                      height: 8,
                      borderRadius: "9999px",
                      background: color,
                      animation:
                        isLive && step.status === "running"
                          ? "delego-trace-pulse 1.2s ease-in-out infinite"
                          : undefined,
                    }}
                  />
                  <span style={{ flex: 1, fontSize: "0.8125rem", fontWeight: 600, color: isFailed ? "#991b1b" : "#111827" }}>
                    {index + 1}. {step.description}
                  </span>
                  <span style={{ fontSize: "0.6875rem", color, fontWeight: 600 }}>{label}</span>
                </button>

                {expanded && step.logs && step.logs.length > 0 && (
                  <div
                    style={{
                      padding: "0 0.75rem 0.75rem 1.625rem",
                      fontSize: "0.75rem",
                      color: isFailed ? "#991b1b" : "#374151",
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.25rem",
                    }}
                    role="region"
                    aria-label="Tool invocation logs"
                  >
                    {step.logs.map((log, i) => (
                      <div key={i} style={{ fontFamily: "monospace", whiteSpace: "pre-wrap", background: "#f3f4f6", padding: "0.5rem", borderRadius: "0.25rem", color: "#111827" }}>
                        {log}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <style>{`
        @keyframes delego-trace-pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.4; transform: scale(1.4); }
        }
      `}</style>
    </div>
  );
}
