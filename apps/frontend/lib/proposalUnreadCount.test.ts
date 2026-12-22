import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "./env";
import { disableDemoMode, enableDemoMode } from "./demoMode";
import {
  buildProposalUnreadCountUrl,
  fetchUnreadProposalCount,
  PROPOSAL_UNREAD_COUNT_PATH,
} from "./proposalUnreadCount";

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

afterEach(() => {
  disableDemoMode();
  vi.restoreAllMocks();
});

describe("buildProposalUnreadCountUrl", () => {
  it("targets the gateway base URL and trims trailing slashes", () => {
    expect(buildProposalUnreadCountUrl("https://gateway.example.com/")).toBe(
      `https://gateway.example.com${PROPOSAL_UNREAD_COUNT_PATH}`
    );
    expect(buildProposalUnreadCountUrl()).toBe(
      `${env.NEXT_PUBLIC_API_URL}${PROPOSAL_UNREAD_COUNT_PATH}`
    );
  });
});

describe("fetchUnreadProposalCount", () => {
  it("returns the count from the gateway response", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ count: 4 }));

    await expect(fetchUnreadProposalCount({ fetchImpl })).resolves.toBe(4);
    expect(fetchImpl).toHaveBeenCalledWith(
      buildProposalUnreadCountUrl(),
      expect.objectContaining({ credentials: "include" })
    );
  });

  it("returns null for a 404 without logging", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(null, 404));

    await expect(fetchUnreadProposalCount({ fetchImpl })).resolves.toBeNull();
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("returns null for other non-OK responses", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(null, 503));

    await expect(fetchUnreadProposalCount({ fetchImpl })).resolves.toBeNull();
  });

  it("returns null for malformed payloads", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ count: "4" }));

    await expect(fetchUnreadProposalCount({ fetchImpl })).resolves.toBeNull();
  });

  it("returns null when the request fails", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("offline"));

    await expect(fetchUnreadProposalCount({ fetchImpl })).resolves.toBeNull();
  });

  it("skips the gateway request entirely in demo mode", async () => {
    enableDemoMode();
    const fetchImpl = vi.fn();

    await expect(fetchUnreadProposalCount({ fetchImpl })).resolves.toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
