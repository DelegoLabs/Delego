import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { Button } from "./Button.js";

/** A call-to-action shown inside an empty state. */
export interface EmptyStateAction {
  /** Text shown on the action. */
  label: string;
  /** Click handler for an action button. */
  onClick?: () => void;
  /** Destination for a link action. Renders an anchor instead of a button. */
  href?: string;
  /** Visual weight of the action. Defaults to the slot's weight. */
  variant?: "primary" | "secondary" | "ghost";
}

/** Props accepted by the shared empty-state component. */
export interface EmptyStateProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  /** Decorative icon or illustration shown above the title. */
  icon?: ReactNode;
  /** Short heading that says what is empty. */
  title: string;
  /** One-line explanation of why the area is empty and what to do next. */
  description?: string;
  /** Main next step, rendered as a primary button or link. */
  primaryAction?: EmptyStateAction;
  /** Optional alternative next step, rendered as a secondary button or link. */
  secondaryAction?: EmptyStateAction;
}

const actionStyles: Record<
  NonNullable<EmptyStateAction["variant"]>,
  CSSProperties
> = {
  primary: {
    background: "var(--ui-button-primary-bg, #2563eb)",
    color: "var(--ui-button-primary-fg, #fff)",
    border: "1px solid transparent",
  },
  secondary: {
    background: "var(--ui-button-secondary-bg, #e5e7eb)",
    color: "var(--ui-button-secondary-fg, #111)",
    border: "1px solid transparent",
  },
  ghost: {
    background: "transparent",
    color: "var(--ui-button-ghost-fg, #2563eb)",
    border: "1px solid var(--ui-button-ghost-border, #2563eb)",
  },
};

function Action({
  action,
  fallbackVariant,
}: {
  action: EmptyStateAction;
  fallbackVariant: "primary" | "secondary";
}) {
  const variant = action.variant ?? fallbackVariant;

  if (action.href) {
    return (
      <a
        href={action.href}
        onClick={action.onClick}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "0.5rem 1rem",
          borderRadius: "0.375rem",
          fontWeight: 500,
          fontSize: "0.875rem",
          lineHeight: 1.4,
          textDecoration: "none",
          ...actionStyles[variant],
        }}
      >
        {action.label}
      </a>
    );
  }

  return (
    <Button variant={variant} onClick={action.onClick}>
      {action.label}
    </Button>
  );
}

/**
 * Shared page-level empty state: an icon, a short title, a one-line
 * description, and optional primary/secondary next-step actions.
 * Colors come from the app's CSS custom properties so dark mode and
 * high-contrast themes stay readable.
 */
export function EmptyState({
  icon,
  title,
  description,
  primaryAction,
  secondaryAction,
  style,
  ...props
}: EmptyStateProps) {
  return (
    <div
      data-testid="empty-state"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        gap: "0.5rem",
        padding: "2.5rem 1.5rem",
        border: "1px solid var(--color-border, #e5e7eb)",
        borderRadius: "0.5rem",
        background: "var(--color-bg-surface, #fff)",
        color: "var(--color-text-primary, #111827)",
        ...style,
      }}
      {...props}
    >
      {icon && (
        <span
          aria-hidden="true"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: "3.5rem",
            height: "3.5rem",
            marginBottom: "0.5rem",
            borderRadius: "9999px",
            background: "var(--color-accent-bg, #eff6ff)",
            color: "var(--color-accent, #2563eb)",
          }}
        >
          {icon}
        </span>
      )}
      <h2
        style={{
          margin: 0,
          fontSize: "1.125rem",
          fontWeight: 600,
          color: "var(--color-text-primary, #111827)",
        }}
      >
        {title}
      </h2>
      {description && (
        <p
          style={{
            margin: 0,
            maxWidth: "28rem",
            fontSize: "0.875rem",
            lineHeight: 1.5,
            color: "var(--color-text-muted, #656b76)",
          }}
        >
          {description}
        </p>
      )}
      {(primaryAction || secondaryAction) && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: "0.75rem",
            marginTop: "0.75rem",
          }}
        >
          {primaryAction && (
            <Action action={primaryAction} fallbackVariant="primary" />
          )}
          {secondaryAction && (
            <Action action={secondaryAction} fallbackVariant="secondary" />
          )}
        </div>
      )}
    </div>
  );
}
