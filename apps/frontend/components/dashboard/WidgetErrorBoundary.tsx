"use client";

import { Component, Fragment, type ErrorInfo, type ReactNode } from "react";
import { Button, Card } from "@delegolabs/ui";
import { classifyFailure, failureCopy } from "../../lib/errorRecovery";

export interface WidgetErrorBoundaryProps {
  name: string;
  minHeight: string;
  children: ReactNode;
}

interface State {
  error: Error | null;
  isOnline: boolean;
  /** Bumped on retry so the failed subtree is remounted, not reused. */
  retryKey: number;
}

/**
 * Widget-level error boundary so a broken query doesn't blank the dashboard.
 * Pair with `Suspense` via `WidgetBoundary` — see docs/dashboard-widget-composition.md.
 *
 * Failures are classified (#1330) so an offline device, an unreachable API and
 * a server error each get their own explanation and retry guidance. Retry is
 * paused while offline — re-running the query there can only fail again.
 */
export class WidgetErrorBoundary extends Component<
  WidgetErrorBoundaryProps,
  State
> {
  state: State = { error: null, isOnline: true, retryKey: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidMount() {
    this.syncOnlineStatus();
    window.addEventListener("online", this.syncOnlineStatus);
    window.addEventListener("offline", this.syncOnlineStatus);
  }

  componentWillUnmount() {
    window.removeEventListener("online", this.syncOnlineStatus);
    window.removeEventListener("offline", this.syncOnlineStatus);
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(
      `Widget "${this.props.name}" failed`,
      error,
      info.componentStack
    );
  }

  private syncOnlineStatus = () => {
    const isOnline = navigator.onLine;
    this.setState((prev) => (prev.isOnline === isOnline ? null : { isOnline }));
  };

  private handleRetry = () => {
    this.setState((prev) => ({ error: null, retryKey: prev.retryKey + 1 }));
  };

  render() {
    const { error, isOnline, retryKey } = this.state;

    if (error) {
      const failure = classifyFailure(error, { isOnline });
      const copy = failureCopy(failure.category);

      return (
        <Card
          title={this.props.name}
          ariaLabel={`${this.props.name} failed to load`}
          className="dashboard-widget dashboard-widget-error"
          style={{ minHeight: this.props.minHeight }}
        >
          <div role="alert" aria-live="polite">
            <p className="stat-label">{copy.title}</p>
            <p>{copy.description}</p>
            {failure.code ? (
              <p className="stat-label" data-testid="widget-error-code">
                Error code: {failure.code}
              </p>
            ) : null}
            {!isOnline ? (
              <p className="stat-label" role="status">
                Retry is paused while you&apos;re offline. It re-enables when
                your connection returns.
              </p>
            ) : null}
            <Button
              variant="secondary"
              onClick={this.handleRetry}
              disabled={!isOnline}
              title={isOnline ? undefined : "Reconnect to retry"}
            >
              Retry
            </Button>
          </div>
        </Card>
      );
    }

    return <Fragment key={retryKey}>{this.props.children}</Fragment>;
  }
}
