import { useId, useState } from 'react';
import useSWR from 'swr';
import { carrierTrackingUrl } from './ShipmentTracker.js';

export interface TrackingCheckpoint {
  title: string;
  location: string;
  timestamp: Date;
  status: "completed" | "current" | "upcoming";
  notes?: string;
  /** Optional per-milestone carrier override for the tracking deep link. */
  carrier?: string;
  /** Optional per-milestone tracking-number override for the deep link. */
  trackingNumber?: string;
}

export interface InteractiveTrackingTimelineProps {
  checkpoints?: TrackingCheckpoint[];
  trackingId?: string;
  /** Carrier name used to build each milestone's tracking deep link. */
  carrier?: string;
  /** Tracking number used to build each milestone's tracking deep link. */
  trackingNumber?: string;
}

const fetcher = (url: string) => fetch(url).then(res => res.json());

function toDate(timestamp: Date | string): Date {
  return timestamp instanceof Date ? timestamp : new Date(timestamp);
}

function rawTimestamp(timestamp: Date | string): string {
  const date = toDate(timestamp);
  return Number.isNaN(date.getTime()) ? String(timestamp) : date.toISOString();
}

export function InteractiveTrackingTimeline({
  checkpoints: initialCheckpoints,
  trackingId,
  carrier,
  trackingNumber
}: InteractiveTrackingTimelineProps) {
  const { data: polledCheckpoints } = useSWR<TrackingCheckpoint[]>(
    trackingId ? `/api/tracking/${trackingId}` : null,
    fetcher,
    { refreshInterval: 5000 }
  );
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const detailsIdPrefix = useId();

  const checkpoints = polledCheckpoints || initialCheckpoints || [];

  const completedCount = checkpoints.filter(c => c.status === "completed").length;
  const totalCount = checkpoints.length;
  const progressPercentage =
    totalCount <= 1
      ? totalCount === 1 && checkpoints[0]?.status === "completed"
        ? 100
        : 0
      : Math.round((completedCount / (totalCount - 1)) * 100);

  return (
    <div style={{ padding: '1rem', fontFamily: 'sans-serif' }}>
      <div style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: 600 }}>
          <span>Transit Progress</span>
          <span>{Math.min(progressPercentage, 100)}%</span>
        </div>
        <div style={{ height: '8px', background: 'var(--color-border-subtle, #e5e7eb)', borderRadius: '4px', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              background: 'var(--color-accent, #2563eb)',
              width: `${Math.min(progressPercentage, 100)}%`,
              transition: 'width 0.5s ease-in-out'
            }}
          />
        </div>
      </div>

      <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        {checkpoints.map((checkpoint, idx) => {
          const isCompleted = checkpoint.status === "completed";
          const isCurrent = checkpoint.status === "current";
          const color = isCompleted
            ? "var(--color-success-text, #059669)"
            : isCurrent
              ? "var(--color-accent, #2563eb)"
              : "var(--color-text-muted, #9ca3af)";
          const bg = isCompleted
            ? "var(--color-stat-positive, #059669)"
            : isCurrent
              ? "var(--color-accent, #2563eb)"
              : "transparent";
          const border = isCompleted || isCurrent ? "none" : "2px solid var(--color-text-muted, #9ca3af)";
          const expanded = expandedIndex === idx;
          const detailsId = `${detailsIdPrefix}-${idx}`;
          const milestoneCarrier = checkpoint.carrier ?? carrier;
          const milestoneTrackingNumber = checkpoint.trackingNumber ?? trackingNumber;
          const trackingUrl = carrierTrackingUrl(
            milestoneCarrier ?? "",
            milestoneTrackingNumber ?? ""
          );
          const hasCarrierContext = Boolean(milestoneCarrier || milestoneTrackingNumber);

          return (
            <li key={idx} style={{ display: 'grid', gridTemplateColumns: '2rem 1fr', gap: '1rem', position: 'relative' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{
                  width: '1.25rem', height: '1.25rem', borderRadius: '50%', background: bg, border, display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1, marginTop: '0.25rem'
                }}>
                  {(isCompleted || isCurrent) && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent-contrast, #ffffff)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                      <circle cx="12" cy="10" r="3"></circle>
                    </svg>
                  )}
                </div>
                {idx < checkpoints.length - 1 && (
                  <div style={{ width: '2px', background: isCompleted ? 'var(--color-stat-positive, #059669)' : 'var(--color-border-subtle, #e5e7eb)', position: 'absolute', top: '1.5rem', bottom: '-1.5rem', left: '0.625rem', zIndex: 0 }} />
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', opacity: checkpoint.status === 'upcoming' ? 0.6 : 1 }}>
                <button
                  type="button"
                  onClick={() => setExpandedIndex(expanded ? null : idx)}
                  aria-expanded={expanded}
                  aria-controls={detailsId}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: '0.25rem',
                    padding: 0,
                    border: 'none',
                    background: 'transparent',
                    textAlign: 'left',
                    cursor: 'pointer',
                    width: '100%',
                    font: 'inherit'
                  }}
                >
                  <span style={{ fontWeight: 600, color: color, fontSize: '0.9rem' }}>
                    {checkpoint.title}
                    <span aria-hidden="true" style={{ marginLeft: '0.375rem', color: 'var(--color-text-muted, #6b7280)', fontSize: '0.75rem' }}>
                      {expanded ? '▾' : '▸'}
                    </span>
                  </span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--color-text-tertiary, #4b5563)' }}>{checkpoint.location}</span>
                  <time style={{ fontSize: '0.75rem', color: 'var(--color-text-muted, #6b7280)' }}>
                    {new Date(checkpoint.timestamp).toLocaleString()}
                  </time>
                </button>
                {checkpoint.notes && (
                  <div style={{ fontSize: '0.8rem', marginTop: '0.25rem', background: 'var(--color-bg-subtle, #f3f4f6)', padding: '0.5rem', borderRadius: '0.375rem' }}>
                    {checkpoint.notes}
                  </div>
                )}
                {expanded && (
                  <div
                    id={detailsId}
                    role="region"
                    aria-label={`${checkpoint.title} details`}
                    style={{
                      marginTop: '0.25rem',
                      padding: '0.5rem',
                      border: '1px solid var(--color-border-subtle, #e5e7eb)',
                      borderRadius: '0.375rem',
                      background: 'var(--color-bg-primary, #f9fafb)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.25rem',
                      fontSize: '0.8rem',
                      color: 'var(--color-text-secondary, #374151)'
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 600 }}>Location: </span>
                      {checkpoint.location || 'Not available'}
                    </div>
                    <div>
                      <span style={{ fontWeight: 600 }}>Raw timestamp: </span>
                      <code>{rawTimestamp(checkpoint.timestamp)}</code>
                    </div>
                    {trackingUrl ? (
                      <a
                        href={trackingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: 'var(--color-accent, #1d4ed8)', fontWeight: 600, alignSelf: 'flex-start' }}
                      >
                        Track on {milestoneCarrier}
                      </a>
                    ) : hasCarrierContext ? (
                      <span style={{ color: 'var(--color-text-muted, #6b7280)' }}>Carrier tracking unavailable</span>
                    ) : null}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
