/**
 * MSW handlers for the merchant directory and storefront endpoints.
 *
 * GET /merchants/directory   — powers useMerchantDirectory / MerchantDirectory page
 * GET /merchants/:id/storefront — powers fetchStorefront / StorePage
 * GET /merchants/:id/products/:productId/inventory — live stock polling
 */

import { http, HttpResponse } from "msw";
import {
  buildDirectoryMerchantList,
  buildStorefront,
  okResponse,
  errorResponse,
} from "../fixtures/merchants";
import type { DirectoryMerchant } from "../../lib/merchantDirectory";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "https://api.example.com";

/** In-memory directory list; replaced by seedMerchants() or demo world. */
let directoryMerchants: DirectoryMerchant[] = buildDirectoryMerchantList(6);

export function seedMerchants(next: DirectoryMerchant[]) {
  directoryMerchants = next;
}

export function resetMerchants() {
  directoryMerchants = buildDirectoryMerchantList(6);
}

export const merchantHandlers = [
  /** Merchant directory listing for the whitelist picker and /store page. */
  http.get(`${BASE_URL}/merchants/directory`, () => {
    return HttpResponse.json(directoryMerchants);
  }),

  /** Public storefront for a single merchant. */
  http.get(`${BASE_URL}/merchants/:merchantId/storefront`, ({ params }) => {
    const merchantId = params.merchantId as string;
    // Build a stable storefront from the merchant ID's char codes as a seed.
    const seed =
      merchantId.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 1000;
    const storefront = buildStorefront(merchantId, seed + 1);
    return HttpResponse.json(okResponse(storefront));
  }),

  /** Inventory / stock depletion poll for a product. */
  http.get(
    `${BASE_URL}/merchants/:merchantId/products/:productId/inventory`,
    ({ params }) => {
      const productId = params.productId as string;
      return HttpResponse.json(
        okResponse({
          productId,
          remainingStock: 42,
          reservedStock: 2,
          allowBackorder: false,
          restockWaitlistCount: 0,
        })
      );
    }
  ),

  /** Restock notify opt-in — always succeeds in mock. */
  http.post(
    `${BASE_URL}/merchants/:merchantId/products/:productId/restock-notify`,
    () => HttpResponse.json(okResponse({ notified: true }))
  ),
];

/** Scenario: empty directory. */
export const merchantHandlersEmpty = [
  http.get(`${BASE_URL}/merchants/directory`, () =>
    HttpResponse.json([])
  ),
];

/** Scenario: gateway error on directory load. */
export const merchantHandlersError = [
  http.get(`${BASE_URL}/merchants/directory`, () =>
    HttpResponse.json(
      errorResponse("Failed to load merchant directory"),
      { status: 503 }
    )
  ),
];

/** Scenario: storefront not found. */
export const storefrontHandlerNotFound = [
  http.get(`${BASE_URL}/merchants/:merchantId/storefront`, () =>
    new HttpResponse(null, { status: 404 })
  ),
];
