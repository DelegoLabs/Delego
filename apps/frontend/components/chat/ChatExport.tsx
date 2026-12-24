"use client";

import { jsPDF } from "jspdf";
import "jspdf-autotable";
import { useEffect, useId, useRef, useState } from "react";
import { useNow } from "../../hooks/useNow";

export interface ChatMessage {
  id: string;
  role: "user" | "agent";
  content: string;
  timestamp: Date;
  txHash?: string;
}

export interface ChatExportOptions {
  format: "pdf" | "markdown";
  includeTimestamps: boolean;
  includeTxHashes: boolean;
  sessionId: string;
}

export interface ChatExportResult {
  content: string;
  blob: Blob;
  filename: string;
}

export interface ChatExportableMessage {
  role: string;
  content: string;
  createdAt?: string | Date;
  timestamp?: string | Date;
  txHash?: string;
}

export interface ChatExportProps {
  messages: readonly ChatExportableMessage[];
  sessionId: string;
  format?: "pdf" | "markdown";
  onExported?: (result: ChatExportResult) => void;
}

function toExportMessages(
  messages: readonly ChatExportableMessage[]
): ChatMessage[] {
  return messages.map((message, index) => {
    const rawTimestamp = message.timestamp ?? message.createdAt;
    const parsed = rawTimestamp instanceof Date
      ? rawTimestamp
      : new Date(rawTimestamp ?? "");
    return {
      id: `message-${index}`,
      role: message.role === "user" ? "user" : "agent",
      content: message.content,
      timestamp: Number.isNaN(parsed.getTime()) ? new Date() : parsed,
      txHash: message.txHash,
    };
  });
}

function generateMarkdown(
  messages: ChatMessage[],
  options: ChatExportOptions,
  now: Date
): string {
  const lines: string[] = [];

  lines.push(
    options.includeTimestamps
      ? `# Chat Export - ${now.toISOString()}`
      : `# Chat Export`
  );
  lines.push(`**Session ID:** ${options.sessionId}`);
  lines.push("");
  lines.push("## Conversation");
  lines.push("");

  messages.forEach((msg, index) => {
    const roleLabel = msg.role === "user" ? "👤 User" : "🤖 Agent";
    const timeLabel = options.includeTimestamps
      ? `**${new Date(msg.timestamp).toLocaleString()}**`
      : "";

    lines.push(`### ${roleLabel} ${index + 1}`);
    if (timeLabel) lines.push(timeLabel);
    lines.push("```");
    lines.push(msg.content);
    lines.push("```");
    lines.push("");

    if (options.includeTxHashes && msg.txHash) {
      lines.push(`**Transaction Hash:** \`${msg.txHash}\``);
      lines.push("");
    }
  });

  return lines.join("\n");
}

function generatePDF(
  messages: ChatMessage[],
  options: ChatExportOptions,
  now: Date
): Blob {
  const doc = new jsPDF();
  let yPos = 10;

  const headerText = options.includeTimestamps
    ? `Chat Export - ${now.toISOString()}`
    : "Chat Export";
  doc.setFontSize(16);
  doc.text(headerText, 14, yPos);
  yPos += 10;

  doc.setFontSize(10);
  doc.text(`Session ID: ${options.sessionId}`, 14, yPos);
  yPos += 8;

  if (options.includeTxHashes) {
    doc.text(
      messages.some((m) => m.txHash)
        ? "Includes transaction hashes"
        : "No transaction hashes",
      14,
      yPos
    );
    yPos += 8;
  }

  yPos += 5;

  const columns = [
    { header: "Role", dataKey: "role" },
    { header: "Message", dataKey: "content" },
  ];
  if (options.includeTimestamps) {
    columns.unshift({ header: "Timestamp", dataKey: "timestamp" });
  }

  const rows = messages.map((msg) => {
    const row: Record<string, string> = {
      role: msg.role === "user" ? "User" : "Agent",
      content: msg.content,
    };
    if (options.includeTimestamps) {
      row.timestamp = new Date(msg.timestamp).toLocaleString();
    }
    return row;
  });

  doc.autoTable({
    startY: yPos,
    columns: columns as any,
    body: rows as any,
    head: [columns.map((col) => col.header)],
    theme: "grid",
    headStyles: {
      fillColor: ["#1e293b"],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
  });

  const finalY = (doc as any).lastAutoTable?.finalY + 10 || yPos + 10;

  if (options.includeTxHashes && messages.some((m) => m.txHash)) {
    doc.setFontSize(10);
    doc.text(
      `Transaction hashes included: ${messages.filter((m) => m.txHash).length}`,
      14,
      finalY
    );
  }

  return doc.output("blob");
}

export function buildChatExport(
  messages: ChatMessage[],
  options: ChatExportOptions,
  now: Date = new Date()
): ChatExportResult {
  if (options.format === "markdown") {
    const content = generateMarkdown(messages, options, now);
    return {
      content,
      blob: new Blob([content], { type: "text/markdown;charset=utf-8" }),
      filename: `chat-export-${options.sessionId}-${now.toISOString()}.md`,
    };
  }

  return {
    content: "",
    blob: generatePDF(messages, options, now),
    filename: `chat-export-${options.sessionId}-${now.toISOString()}.pdf`,
  };
}

export function downloadChatExport(result: ChatExportResult): void {
  const url = URL.createObjectURL(result.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = result.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function useChatExport(
  messages: ChatMessage[],
  options: ChatExportOptions
): ChatExportResult & { exportFile: () => ChatExportResult } {
  const now = useNow(60_000);

  function exportFile(): ChatExportResult {
    const result = buildChatExport(messages, options, now);
    downloadChatExport(result);
    return result;
  }

  return { ...buildChatExport(messages, options, now), exportFile };
}

const EXPORT_PILL_STYLE: React.CSSProperties = {
  border: "1px solid #e5e7eb",
  background: "#f9fafb",
  cursor: "pointer",
  fontSize: "0.75rem",
  fontWeight: 500,
  lineHeight: 1,
  padding: "0.3125rem 0.625rem",
  borderRadius: "9999px",
  color: "#374151",
  display: "flex",
  alignItems: "center",
  gap: "0.3rem",
};

/** Header-toolbar export control for the Buyer Agent chat transcript. */
export function ChatExport({
  messages,
  sessionId,
  format = "markdown",
  onExported,
}: ChatExportProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  function closeMenu(restoreFocus: boolean) {
    setMenuOpen(false);
    if (restoreFocus) menuTriggerRef.current?.focus();
  }

  function handleExport(selectedFormat: "pdf" | "markdown") {
    const result = buildChatExport(
      toExportMessages(messages),
      {
        format: selectedFormat,
        includeTimestamps: true,
        includeTxHashes: true,
        sessionId,
      },
      new Date()
    );
    downloadChatExport(result);
    onExported?.(result);
  }

  useEffect(() => {
    if (!menuOpen) return;
    menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeMenu(true);
        return;
      }
      if (event.key !== "Tab") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const buttons = Array.from(
        menuRef.current?.querySelectorAll<HTMLButtonElement>(
          "button:not([disabled])"
        ) ?? []
      );
      if (buttons.length === 0) return;
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.shiftKey
        ? buttons[(index <= 0 ? buttons.length : index) - 1]
        : buttons[(index + 1) % buttons.length];
      next.focus();
    }

    function onMouseDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        menuRef.current?.contains(target) ||
        menuTriggerRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu(false);
    }

    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, [menuOpen]);

  return (
    <div style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        onClick={() => handleExport(format)}
        aria-label="Export chat"
        data-testid="chat-export-button"
        title={`Export chat as ${format === "pdf" ? "PDF" : "Markdown"}`}
        style={{ ...EXPORT_PILL_STYLE, borderRadius: "9999px 0 0 9999px" }}
      >
        <span aria-hidden="true">⬇</span>
        Export
      </button>
      <button
        ref={menuTriggerRef}
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        aria-label="Choose export format"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? menuId : undefined}
        data-testid="chat-export-format-toggle"
        title="Choose export format"
        style={{
          ...EXPORT_PILL_STYLE,
          borderLeft: "none",
          borderRadius: "0 9999px 9999px 0",
          padding: "0.3125rem 0.5rem",
        }}
      >
        <span aria-hidden="true">▾</span>
      </button>

      {menuOpen && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Export format"
          data-testid="chat-export-menu"
          style={{
            position: "absolute",
            top: "calc(100% + 0.5rem)",
            right: 0,
            zIndex: 10,
            minWidth: "11rem",
            padding: "0.375rem",
            border: "1px solid #e5e7eb",
            borderRadius: "0.625rem",
            background: "#fff",
            boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
            display: "flex",
            flexDirection: "column",
            gap: "0.125rem",
          }}
        >
          {([
            ["markdown", "Markdown (.md)"],
            ["pdf", "PDF (.pdf)"],
          ] as const).map(([option, label]) => (
            <button
              key={option}
              type="button"
              role="menuitem"
              onClick={() => {
                closeMenu(false);
                handleExport(option);
              }}
              data-testid={`chat-export-${option}`}
              style={{
                border: "none",
                background: "transparent",
                cursor: "pointer",
                textAlign: "left",
                padding: "0.5rem 0.625rem",
                borderRadius: "0.375rem",
                fontSize: "0.8125rem",
                color: "#374151",
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
