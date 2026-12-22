"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@delegolabs/ui";
import { useFocusTrap } from "../hooks/useFocusTrap";

export interface ConfirmDialogProps {
  isOpen: boolean;
  /** Short question naming the action, e.g. "Switch to Mainnet?". */
  title: string;
  /** Consequence of confirming. Plain text or inline markup. */
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** `danger` styles the confirm action as destructive. */
  tone?: "default" | "danger";
  /** Caller-owned in-flight flag; disables both actions and Escape. */
  busy?: boolean;
  onConfirm: () => void | Promise<unknown>;
  onCancel: () => void;
}

/**
 * Shared accessible confirmation dialog (#1329), replacing `window.confirm()`.
 *
 * Focus moves to Cancel on open — the non-destructive default — Tab is trapped
 * inside the panel, Escape cancels, and focus returns to the control that
 * opened the dialog once it closes. The caller owns the side effect: it closes
 * the dialog from `onConfirm`/`onCancel`, so a failed action can keep the
 * dialog open with its own error message.
 */
export function ConfirmDialog({
  isOpen,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "default",
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState(false);
  const titleId = useId();
  const descriptionId = useId();

  const isBusy = busy || pending;

  // Cancel is the first tabbable control, so the trap's default initial focus
  // lands on the safe choice rather than the destructive one.
  useFocusTrap({
    containerRef: dialogRef,
    isActive: isOpen,
    onEscape: isBusy ? undefined : onCancel,
  });

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  async function handleConfirm() {
    if (isBusy) return;
    const result = onConfirm();
    if (result && typeof (result as Promise<unknown>).then === "function") {
      setPending(true);
      try {
        await result;
      } finally {
        setPending(false);
      }
    }
  }

  return (
    <div
      className="confirm-dialog-overlay"
      onClick={isBusy ? undefined : onCancel}
      data-testid="confirm-dialog-backdrop"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={isBusy || undefined}
        tabIndex={-1}
        className="confirm-dialog"
        data-testid="confirm-dialog"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="confirm-dialog-title">
          {title}
        </h2>
        <div id={descriptionId} className="confirm-dialog-description">
          {description}
        </div>
        <div className="confirm-dialog-actions">
          <Button variant="ghost" onClick={onCancel} disabled={isBusy}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "destructive" : "primary"}
            onClick={() => void handleConfirm()}
            loading={pending}
            disabled={isBusy}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
