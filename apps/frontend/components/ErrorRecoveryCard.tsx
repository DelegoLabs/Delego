"use client";

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import * as Sentry from "@sentry/nextjs";
import { classifyFailure, type FailureCategory } from "../lib/errorRecovery";

/**
 * Error shape Next.js hands to `error.tsx` / `global-error.tsx`. On a server
 * render Next strips the message and adds a `digest` hash that correlates the
 * client-side report with the server log.
 */
export type RecoverableError = Error & { digest?: string };

/** Serializable, stack-free view of a recoverable error. */
export interface ErrorSummary {
  name: string;
  message: string;
  digest?: string;
}

export interface ErrorRecoveryCardProps {
  error: RecoverableError;
  /** Next.js `reset()` — re-renders the failed segment. */
  reset: () => void;
  /** Destination for "Return to Dashboard"; defaults to the app root. */
  dashboardHref?: string;
  /** Boundary identity — used as the Sentry tag and console prefix. */
  boundary?: string;
}

/**
 * Reduce an error to the metadata that is safe to display and log. The stack is
 * deliberately dropped so internal server paths and frame details cannot leak
 * into the UI or the console (#747).
 */
export function summarizeError(error: RecoverableError): ErrorSummary {
  const summary: ErrorSummary = {
    name: error.name || "Error",
    message: error.message || "",
  };
  if (error.digest) summary.digest = error.digest;
  return summary;
}

/**
 * Report a boundary error to both console and Sentry. The console receives the
 * stack-free summary plus the digest; Sentry receives the full exception (its
 * diagnostic value) tagged with the digest shown to the user, and the client
 * config's `beforeSend` still scrubs PII before transmission (#747).
 */
export function reportClientError(
  error: RecoverableError,
  boundary: string
): void {
  const summary = summarizeError(error);
  console.error(`[${boundary}] uncaught error`, summary);

  Sentry.withScope((scope) => {
    scope.setTag("error.boundary", boundary);
    if (summary.digest) {
      scope.setTag("error.digest", summary.digest);
      scope.setExtra("digest", summary.digest);
    }
    Sentry.captureException(error);
  });
}

const cardStyle: CSSProperties = {
  boxSizing: "border-box",
  width: "100%",
  maxWidth: "32rem",
  padding: "2rem 1.5rem",
  borderRadius: "0.75rem",
  border: "1px solid var(--color-border, #e5e7eb)",
  background: "var(--color-card-bg, #ffffff)",
  boxShadow: "0 1px 3px rgba(0, 0, 0, 0.08)",
  textAlign: "center",
};

const titleStyle: CSSProperties = {
  margin: "0 0 0.5rem",
  fontSize: "1.25rem",
  fontWeight: 600,
  color: "var(--color-text-primary, #111827)",
};

const descriptionStyle: CSSProperties = {
  margin: "0 0 1rem",
  fontSize: "0.9375rem",
  lineHeight: 1.5,
  color: "var(--color-text-secondary, #4b5563)",
};

const referenceStyle: CSSProperties = {
  margin: "0 0 1.5rem",
  fontSize: "0.8125rem",
  color: "var(--color-text-muted, #6b7280)",
};

const codeStyle: CSSProperties = {
  padding: "0.125rem 0.375rem",
  borderRadius: "0.25rem",
  background: "var(--color-bg-subtle, #f3f4f6)",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: "0.8125rem",
  color: "var(--color-text-primary, #111827)",
};

const actionsStyle: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: "0.75rem",
  justifyContent: "center",
};

const primaryActionStyle: CSSProperties = {
  padding: "0.625rem 1.25rem",
  borderRadius: "0.375rem",
  border: "none",
  background: "var(--color-primary, #2563eb)",
  color: "var(--color-primary-fg, #ffffff)",
  fontWeight: 500,
  fontSize: "0.9375rem",
  cursor: "pointer",
};

const secondaryActionStyle: CSSProperties = {
  display: "inline-block",
  padding: "0.625rem 1.25rem",
  borderRadius: "0.375rem",
  border: "1px solid var(--color-border, #d1d5db)",
  background: "transparent",
  color: "var(--color-text-primary, #111827)",
  fontWeight: 500,
  fontSize: "0.9375rem",
  textDecoration: "none",
};

const diagnosticStyle: CSSProperties = {
  marginTop: "1.5rem",
  padding: "1rem",
  borderRadius: "0.5rem",
  background: "var(--color-bg-subtle, #f3f4f6)",
  border: "1px solid var(--color-border, #e5e7eb)",
  textAlign: "left",
};

const diagnosticHeaderStyle: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: "0.75rem",
  fontSize: "0.8125rem",
  fontWeight: 600,
  color: "var(--color-text-primary, #111827)",
};

const diagnosticContentStyle: CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: "0.75rem",
  color: "var(--color-text-secondary, #4b5563)",
  whiteSpace: "pre-wrap",
  wordBreak: "break-all",
};

const collapseButtonStyle: CSSProperties = {
  background: "none",
  border: "none",
  cursor: "pointer",
  fontSize: "0.75rem",
  color: "var(--color-primary, #2563eb)",
  padding: 0,
};

type RecoveryLocale = "en" | "de";
type KnownFailureCategory = Exclude<FailureCategory, "unknown">;

interface FailureMessage {
  title: string;
  description: string;
}

const recoveryCopy: Record<
  RecoveryLocale,
  {
    title: string;
    description: string;
    errorReference: string;
    failureHint: string;
    offlineStatus: string;
    offlineRetryHint: string;
    tryAgain: string;
    returnToDashboard: string;
    failures: Record<KnownFailureCategory, FailureMessage>;
  }
> = {
  en: {
    title: "Something went wrong",
    description:
      "An unexpected error stopped this page from loading. Nothing was lost — try again, or head back to the dashboard.",
    errorReference: "Error reference:",
    failureHint: "Error code:",
    offlineStatus:
      "Try Again is paused while you're offline. It re-enables as soon as your connection returns.",
    offlineRetryHint: "Reconnect to the internet to try again.",
    tryAgain: "Try Again",
    returnToDashboard: "Return to Dashboard",
    failures: {
      offline: {
        title: "You're offline",
        description:
          "This page needs a connection to load. Your data is safe — reconnect to the internet, then try again.",
      },
      network: {
        title: "Can't reach Delego",
        description:
          "The request didn't get through. Check your connection, then try again.",
      },
      http: {
        title: "Delego couldn't complete that request",
        description:
          "The server ran into a problem. This is usually temporary — wait a moment, then try again.",
      },
    },
  },
  de: {
    title: "Etwas ist schiefgelaufen",
    description:
      "Ein unerwarteter Fehler hat das Laden dieser Seite verhindert. Es ist nichts verloren gegangen — versuche es erneut oder kehre zum Dashboard zurück.",
    errorReference: "Fehlerreferenz:",
    failureHint: "Fehlercode:",
    offlineStatus:
      "Erneut versuchen ist pausiert, solange du offline bist. Es wird wieder aktiviert, sobald die Verbindung zurück ist.",
    offlineRetryHint:
      "Stelle die Internetverbindung wieder her, um es erneut zu versuchen.",
    tryAgain: "Erneut versuchen",
    returnToDashboard: "Zurück zum Dashboard",
    failures: {
      offline: {
        title: "Du bist offline",
        description:
          "Diese Seite braucht eine Verbindung. Deine Daten sind sicher — stelle die Internetverbindung wieder her und versuche es dann erneut.",
      },
      network: {
        title: "Delego ist nicht erreichbar",
        description:
          "Die Anfrage kam nicht durch. Prüfe deine Verbindung und versuche es dann erneut.",
      },
      http: {
        title: "Delego konnte die Anfrage nicht abschließen",
        description:
          "Auf dem Server ist ein Problem aufgetreten. Das ist meist vorübergehend — warte einen Moment und versuche es dann erneut.",
      },
    },
  },
};

function getRecoveryLocale(boundary: string): RecoveryLocale {
  const cookieLocale = document.cookie.match(
    /(?:^|;\s*)delego_locale=([^;]+)/
  )?.[1];
  const documentLocale = document.documentElement.lang;
  const language =
    cookieLocale ??
    (boundary === "global-error" && documentLocale === "en"
      ? navigator.language
      : documentLocale || navigator.language);
  return language.toLowerCase().startsWith("de") ? "de" : "en";
}

/**
 * Resilient, dependency-free recovery card shared by the route and root error
 * boundaries (#747). Renders an `aria-live` alert with a working `Try Again`
 * action, a `Return to Dashboard` link, and the server error digest — but never
 * the raw message or stack trace.
 */
export function ErrorRecoveryCard({
  error,
  reset,
  dashboardHref = "/",
  boundary = "global-error",
}: ErrorRecoveryCardProps) {
  const [locale, setLocale] = useState<RecoveryLocale>("en");
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    reportClientError(error, boundary);
  }, [error, boundary]);

  useEffect(() => {
    setLocale(getRecoveryLocale(boundary));
  }, [boundary]);

  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const digest = error.digest;
  const copy = recoveryCopy[locale];
  const classification = classifyFailure(error, { isOnline });
  const failure =
    classification.category === "unknown"
      ? { title: copy.title, description: copy.description }
      : copy.failures[classification.category];
  const isDev = process.env.NODE_ENV === "development";
  const diagnosticInfo = isDev
    ? `${error.name}: ${error.message}${error.stack ? `\n\n${error.stack}` : ""}`
    : null;

  return (
    <section
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
      data-testid="error-recovery-card"
      style={cardStyle}
    >
      <h1 style={titleStyle}>{failure.title}</h1>
      <p style={descriptionStyle}>{failure.description}</p>
      {classification.code ? (
        <p style={referenceStyle} data-testid="error-failure-hint">
          {copy.failureHint} <code style={codeStyle}>{classification.code}</code>
        </p>
      ) : null}
      {digest ? (
        <p style={referenceStyle}>
          {copy.errorReference} <code style={codeStyle}>{digest}</code>
        </p>
      ) : null}
      {!isOnline ? (
        <p
          id="error-recovery-offline-status"
          role="status"
          style={referenceStyle}
        >
          {copy.offlineStatus}
        </p>
      ) : null}
      <div style={actionsStyle}>
        <button
          type="button"
          onClick={reset}
          style={
            isOnline
              ? primaryActionStyle
              : { ...primaryActionStyle, opacity: 0.6, cursor: "not-allowed" }
          }
          disabled={!isOnline}
          aria-describedby={
            isOnline ? undefined : "error-recovery-offline-status"
          }
          title={isOnline ? undefined : copy.offlineRetryHint}
          className="focus-visible-ring"
        >
          {copy.tryAgain}
        </button>
        {/* A plain anchor forces a full document reload, which clears any
            corrupted client state — and works even when the router itself is
            the thing that failed, unlike `next/link`. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- error boundary must not depend on the client router */}
        <a href={dashboardHref} style={secondaryActionStyle}>
          {copy.returnToDashboard}
        </a>
      </div>
      {isDev && diagnosticInfo && (
        <div style={diagnosticStyle}>
          <div style={diagnosticHeaderStyle}>
            <span>Diagnostic Details</span>
            <button
              type="button"
              style={collapseButtonStyle}
              onClick={() => setShowDiagnostics(!showDiagnostics)}
            >
              {showDiagnostics ? "Hide" : "Show"}
            </button>
          </div>
          {showDiagnostics && (
            <div style={diagnosticContentStyle}>{diagnosticInfo}</div>
          )}
        </div>
      )}
    </section>
  );
}
