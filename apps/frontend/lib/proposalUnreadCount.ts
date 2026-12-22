import { env } from "./env";
import { isDemoMode } from "./demoMode";

/** Gateway path for the buyer's unread purchase-proposal badge count. */
export const PROPOSAL_UNREAD_COUNT_PATH = "/api/proposals/unread-count";

/**
 * Absolute gateway URL for the unread-proposal count. Exported so URL
 * construction can be tested without issuing a request.
 */
export function buildProposalUnreadCountUrl(
  baseUrl: string = env.NEXT_PUBLIC_API_URL
): string {
  return `${baseUrl.replace(/\/+$/, "")}${PROPOSAL_UNREAD_COUNT_PATH}`;
}

export interface UnreadProposalCountOptions {
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

/**
 * Fetches the unread proposal count from the API gateway.
 *
 * Returns `null` when there is nothing new to display: demo mode (no gateway
 * request at all), an endpoint the gateway does not expose yet (404), or a
 * network/parse failure. Callers keep their previous badge value, so a
 * transient failure never flashes a misleading count. No logging happens
 * here because the header polls this on every route; an unavailable endpoint
 * must not flood the console.
 */
export async function fetchUnreadProposalCount(
  options: UnreadProposalCountOptions = {}
): Promise<number | null> {
  if (isDemoMode()) return null;

  const doFetch = options.fetchImpl ?? fetch;
  try {
    const res = await doFetch(buildProposalUnreadCountUrl(), {
      signal: options.signal,
      credentials: "include",
    });
    if (!res.ok) return null;
    return parseUnreadProposalCount(await res.json());
  } catch {
    return null;
  }
}

function parseUnreadProposalCount(data: unknown): number | null {
  if (typeof data !== "object" || data === null) return null;
  const count = (data as { count?: unknown }).count;
  if (typeof count !== "number" || !Number.isFinite(count) || count < 0) {
    return null;
  }
  return Math.floor(count);
}
