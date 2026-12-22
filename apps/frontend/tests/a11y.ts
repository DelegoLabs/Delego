import { expect } from "vitest";
import { toHaveNoViolations } from "vitest-axe/dist/matchers";

/**
 * Asserts an axe result has no violations.
 *
 * The matcher is invoked directly because vitest-axe@0.1.0 ships matcher
 * types for the pre-Vitest 2 global `Vi` namespace, so `expect(...).toHaveNoViolations()`
 * does not type-check against Vitest 2's `Assertion`.
 */
export function expectNoA11yViolations(
  results: Parameters<typeof toHaveNoViolations>[0]
): void {
  const { pass, message } = toHaveNoViolations(results);
  expect(pass, message()).toBe(true);
}
