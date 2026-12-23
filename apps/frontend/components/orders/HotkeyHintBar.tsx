"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "delego_approvals_hotkey_hint_dismissed";

const HINTS: Array<{ keys: string; action: string }> = [
  { keys: "j / k", action: "Move" },
  { keys: "a", action: "Approve" },
  { keys: "r", action: "Reject" },
  { keys: "Enter", action: "Details" },
];

export interface HotkeyHintBarProps {
  /** Opens the full keyboard shortcut list. */
  onShowAll: () => void;
}

/** Compact reminder of the approval queue keys, dismissed once per browser. */
export function HotkeyHintBar({ onShowAll }: HotkeyHintBarProps) {
  // Hidden until storage has been read, so a dismissed bar never flashes and
  // the server and client render the same markup.
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      setVisible(window.localStorage.getItem(STORAGE_KEY) === null);
    } catch {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Storage is unavailable, so the choice lasts for this visit only.
    }
  };

  return (
    <div
      className="hotkey-hint-bar"
      role="group"
      aria-label="Keyboard shortcut hints"
      // Enter on these buttons presses the button, not the focused order.
      data-keeps-enter
    >
      {HINTS.map((hint) => (
        <span key={hint.keys} className="hotkey-hint">
          <kbd>{hint.keys}</kbd> {hint.action}
        </span>
      ))}
      <button type="button" className="hotkey-hint-all" onClick={onShowAll}>
        All shortcuts
      </button>
      <button
        type="button"
        className="hotkey-hint-dismiss"
        onClick={dismiss}
        aria-label="Dismiss keyboard hints"
      >
        ×
      </button>
    </div>
  );
}
