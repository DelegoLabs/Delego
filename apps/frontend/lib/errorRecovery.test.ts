import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyFailure, failureCopy } from "./errorRecovery";

function withStatus(message: string, status: number): Error {
  const error = new Error(message) as Error & { status: number };
  error.status = status;
  return error;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("classifyFailure", () => {
  it("treats a known-offline device as offline regardless of the error", () => {
    expect(
      classifyFailure(new TypeError("Failed to fetch"), { isOnline: false })
    ).toEqual({ category: "offline", code: "OFFLINE", status: null });
  });

  it("detects the browser reporting offline", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(classifyFailure(new Error("boom")).category).toBe("offline");
  });

  it("classifies a fetch TypeError as a network failure", () => {
    expect(classifyFailure(new TypeError("Failed to fetch"))).toEqual({
      category: "network",
      code: "NETWORK",
      status: null,
    });
  });

  it("classifies DNS resolution failures as network failures", () => {
    expect(
      classifyFailure(new Error("getaddrinfo ENOTFOUND api.delego.test")).code
    ).toBe("NETWORK");
    expect(
      classifyFailure(new Error("net::ERR_NAME_NOT_RESOLVED")).category
    ).toBe("network");
  });

  it("classifies an HTTP status on the error as an HTTP failure", () => {
    expect(classifyFailure(withStatus("boom", 503))).toEqual({
      category: "http",
      code: "HTTP 503",
      status: 503,
    });
  });

  it("reads an HTTP status out of a message when no field is present", () => {
    expect(classifyFailure(new Error("Request failed with HTTP 502"))).toEqual({
      category: "http",
      code: "HTTP 502",
      status: 502,
    });
  });

  it("prefers offline over a network message when the device is offline", () => {
    expect(
      classifyFailure(new TypeError("Failed to fetch"), { isOnline: false })
        .category
    ).toBe("offline");
  });

  it("falls back to unknown for opaque render errors", () => {
    expect(
      classifyFailure(new Error("cannot read properties of null"))
    ).toEqual({ category: "unknown", code: null, status: null });
  });

  it("never echoes the raw error message in its code hint", () => {
    const result = classifyFailure(
      new Error("database connection refused for internal table orders")
    );
    expect(result.code).toBeNull();
  });
});

describe("failureCopy", () => {
  it("gives each category distinct, user-facing guidance", () => {
    const categories = ["offline", "network", "http", "unknown"] as const;
    const titles = categories.map((category) => failureCopy(category).title);
    expect(new Set(titles).size).toBe(categories.length);
    for (const category of categories) {
      expect(failureCopy(category).description.length).toBeGreaterThan(20);
    }
  });
});
