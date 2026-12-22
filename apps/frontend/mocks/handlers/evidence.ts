/**
 * MSW handlers for the dispute evidence endpoints.
 *
 * GET  /escrows/:id/evidence         — fetch evidence bundle for a dispute
 * POST /escrows/:id/evidence/request — request the merchant adds more proof
 */

import { http, HttpResponse } from "msw";
import {
  buildEvidenceBundle,
  okResponse,
  errorResponse,
} from "../fixtures/evidence";
import type { DisputeEvidenceBundle } from "../../types/dispute-evidence";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "https://api.example.com";

/** In-memory store: escrowId → evidence bundle. */
let evidenceByEscrowId = new Map<string, DisputeEvidenceBundle>();

export function seedEvidence(escrowId: string, bundle: DisputeEvidenceBundle) {
  evidenceByEscrowId.set(escrowId, bundle);
}

export function resetEvidence() {
  evidenceByEscrowId = new Map();
}

export const evidenceHandlers = [
  /**
   * GET /escrows/:id/evidence
   * Returns the evidence bundle if the escrow has an open dispute,
   * otherwise 404.
   */
  http.get(`${BASE_URL}/escrows/:id/evidence`, ({ params }) => {
    const escrowId = params.id as string;
    // Lazily build a fixture the first time an escrow is queried so test
    // helpers don't need to seed every escrow in advance.
    if (!evidenceByEscrowId.has(escrowId)) {
      evidenceByEscrowId.set(escrowId, buildEvidenceBundle(escrowId));
    }
    const bundle = evidenceByEscrowId.get(escrowId)!;
    return HttpResponse.json(okResponse(bundle));
  }),

  /**
   * POST /escrows/:id/evidence/request
   * Records that a request was sent and returns a timestamp.
   */
  http.post(`${BASE_URL}/escrows/:id/evidence/request`, ({ params }) => {
    const escrowId = params.id as string;
    const bundle = evidenceByEscrowId.get(escrowId);
    if (!bundle) {
      return HttpResponse.json(
        errorResponse("No dispute found for this escrow", "not_found"),
        { status: 404 }
      );
    }
    return HttpResponse.json(
      okResponse({
        requestedAt: new Date().toISOString(),
        message:
          "Request sent. The merchant has been notified to provide additional evidence.",
      })
    );
  }),
];

/** Scenario: dispute not found (no evidence bundle). */
export const evidenceHandlersNotFound = [
  http.get(`${BASE_URL}/escrows/:id/evidence`, () =>
    new HttpResponse(null, { status: 404 })
  ),
];

/** Scenario: gateway error. */
export const evidenceHandlersError = [
  http.get(`${BASE_URL}/escrows/:id/evidence`, () =>
    HttpResponse.json(
      errorResponse("Failed to load evidence", "internal_error"),
      { status: 500 }
    )
  ),
];
