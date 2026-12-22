import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  OPTIONAL_LEDGER_MODULES,
  applyOptionalLedgerAliases,
  isResolvableFrom,
} from "./optionalLedgerModules";

describe("optional Ledger module resolution (#1310)", () => {
  it("finds packages inside an absolute node_modules directory", () => {
    const base = "/repo/node_modules/.pnpm/node_modules";
    const packageJson = path.join(
      base,
      "@ledgerhq",
      "hw-app-str",
      "package.json"
    );
    const exists = (candidate: string) => candidate === packageJson;

    expect(isResolvableFrom("@ledgerhq/hw-app-str", [base], exists)).toBe(true);
    expect(
      isResolvableFrom("@ledgerhq/hw-transport-webhid", [base], exists)
    ).toBe(false);
  });

  it("resolves relative search paths against the working directory", () => {
    const expected = path.join(
      process.cwd(),
      "node_modules",
      "@ledgerhq",
      "hw-app-str",
      "package.json"
    );
    const checked: string[] = [];

    const resolved = isResolvableFrom(
      "@ledgerhq/hw-app-str",
      ["node_modules"],
      (candidate) => {
        checked.push(candidate);
        return candidate === expected;
      }
    );

    expect(resolved).toBe(true);
    expect(checked).toContain(expected);
  });

  it("keeps the webpack alias untouched when both packages resolve", () => {
    const resolveConfig = {
      modules: ["/repo/node_modules"],
      alias: { existing: "alias-target" },
    };

    applyOptionalLedgerAliases(resolveConfig, () => true);

    expect(resolveConfig.alias).toEqual({ existing: "alias-target" });
  });

  it("aliases missing packages to an empty module", () => {
    const resolveConfig = {
      modules: ["/repo/node_modules"],
      alias: { existing: "alias-target" },
    };

    applyOptionalLedgerAliases(resolveConfig, () => false);

    expect(resolveConfig.alias).toEqual({
      existing: "alias-target",
      "@ledgerhq/hw-transport-webhid": false,
      "@ledgerhq/hw-app-str": false,
    });
  });

  it("creates an alias map when the resolve config has none", () => {
    const resolveConfig: {
      modules: string[];
      alias?: Record<string, unknown>;
    } = { modules: [] };

    applyOptionalLedgerAliases(resolveConfig, () => false);

    expect(Object.keys(resolveConfig.alias ?? {})).toEqual([
      ...OPTIONAL_LEDGER_MODULES,
    ]);
  });

  it("aliases only the packages that are actually missing", () => {
    const resolveConfig: {
      modules: string[];
      alias?: Record<string, unknown>;
    } = { modules: ["/repo/node_modules"] };
    const installed = path.join(
      "/repo/node_modules",
      "@ledgerhq",
      "hw-app-str",
      "package.json"
    );

    applyOptionalLedgerAliases(
      resolveConfig,
      (candidate) => candidate === installed
    );

    expect(resolveConfig.alias).toEqual({
      "@ledgerhq/hw-transport-webhid": false,
    });
  });
});
