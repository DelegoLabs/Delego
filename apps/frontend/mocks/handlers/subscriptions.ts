/**
 * MSW handlers for subscription management endpoints.
 *
 * GET  /subscriptions              — list all subscriptions
 * POST /subscriptions/:id/pause    — pause a subscription
 * POST /subscriptions/:id/resume   — resume a subscription
 * POST /subscriptions/:id/cancel   — cancel a subscription
 */

import { http, HttpResponse } from "msw";
import {
  buildSubscriptionList,
  okResponse,
  errorResponse,
} from "../fixtures/subscriptions";
import type { SubscriptionPlan } from "../../lib/subscriptions";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "https://api.example.com";

/** In-memory list of subscriptions; replaced between tests. */
let subscriptions: SubscriptionPlan[] = buildSubscriptionList(3);

export function seedSubscriptions(next: SubscriptionPlan[]) {
  subscriptions = next;
}

export function resetSubscriptions() {
  subscriptions = buildSubscriptionList(3);
}

function applyAction(
  id: string,
  action: "pause" | "resume" | "cancel"
): SubscriptionPlan | null {
  const statusMap = { pause: "paused", resume: "active", cancel: "cancelled" } as const;
  const idx = subscriptions.findIndex((s) => s.subscriptionId === id);
  if (idx === -1) return null;
  subscriptions = subscriptions.map((s, i) =>
    i === idx ? { ...s, status: statusMap[action] } : s
  );
  return subscriptions[idx];
}

export const subscriptionHandlers = [
  http.get(`${BASE_URL}/subscriptions`, () => {
    return HttpResponse.json(okResponse(subscriptions));
  }),

  http.post(`${BASE_URL}/subscriptions/:id/pause`, ({ params }) => {
    const updated = applyAction(params.id as string, "pause");
    if (!updated) {
      return HttpResponse.json(
        errorResponse("Subscription not found", "not_found"),
        { status: 404 }
      );
    }
    return HttpResponse.json(okResponse(updated));
  }),

  http.post(`${BASE_URL}/subscriptions/:id/resume`, ({ params }) => {
    const updated = applyAction(params.id as string, "resume");
    if (!updated) {
      return HttpResponse.json(
        errorResponse("Subscription not found", "not_found"),
        { status: 404 }
      );
    }
    return HttpResponse.json(okResponse(updated));
  }),

  http.post(`${BASE_URL}/subscriptions/:id/cancel`, ({ params }) => {
    const updated = applyAction(params.id as string, "cancel");
    if (!updated) {
      return HttpResponse.json(
        errorResponse("Subscription not found", "not_found"),
        { status: 404 }
      );
    }
    return HttpResponse.json(okResponse(updated));
  }),
];

/** Scenario: empty subscription list. */
export const subscriptionHandlersEmpty = [
  http.get(`${BASE_URL}/subscriptions`, () =>
    HttpResponse.json(okResponse([]))
  ),
];

/** Scenario: gateway error. */
export const subscriptionHandlersError = [
  http.get(`${BASE_URL}/subscriptions`, () =>
    HttpResponse.json(
      errorResponse("Failed to load subscriptions"),
      { status: 500 }
    )
  ),
];
