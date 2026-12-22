/**
 * Deterministic dispute evidence bundle fixtures for MSW handlers.
 */

import type { DisputeEvidenceBundle } from "../../types/dispute-evidence";

export { okResponse, errorResponse } from "./escrows";

/** Build a canned evidence bundle for a given escrow ID. */
export function buildEvidenceBundle(
  escrowId: string,
  overrides: Partial<DisputeEvidenceBundle> = {}
): DisputeEvidenceBundle {
  const deadline = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
  return {
    disputeId: `dispute-${escrowId}`,
    buyerStatement:
      "The item arrived damaged. The screen is cracked and the packaging was clearly mishandled during shipping.",
    buyerImages: [
      "https://images.unsplash.com/photo-1587825140708-dfaf72ae4b04?w=800",
      "https://images.unsplash.com/photo-1491553895911-0055eca6402d?w=800",
    ],
    merchantStatement:
      "We have photographic proof of proper packaging and a valid carrier scan confirming the item left our warehouse in perfect condition.",
    merchantImages: [
      "https://images.unsplash.com/photo-1512436991641-6745cdb1723f?w=800",
    ],
    resolutionDeadline: deadline,
    status: "open",
    ...overrides,
  };
}
