import type { AxeMatchers } from "vitest-axe/matchers";

// vitest-axe@0.1.0's "extend-expect" types target the pre-1.0 global `Vi`
// namespace. Vitest 2's `Assertion` inherits from `Chai.Assertion`, so augment
// both the Chai namespace and the `vitest` module.
declare global {
  namespace Chai {
    // eslint-disable-next-line @typescript-eslint/no-empty-interface
    interface Assertion extends AxeMatchers {}
  }
}

declare module "vitest" {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-empty-interface
  interface Assertion<T = any> extends AxeMatchers {}
  // eslint-disable-next-line @typescript-eslint/no-empty-interface
  interface AsymmetricMatchersContaining extends AxeMatchers {}
}
