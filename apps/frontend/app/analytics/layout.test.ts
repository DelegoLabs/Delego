import { describe, expect, it } from "vitest";
import { metadata } from "./layout";

describe("AnalyticsLayout metadata", () => {
  it("leaves the Delego suffix to the root title template", () => {
    expect(metadata.title).toBe("Analytics");
  });
});
