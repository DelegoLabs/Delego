import fs from "node:fs";
import path from "node:path";

/**
 * Ledger hardware-wallet packages (#1310).
 *
 * They are declared in `package.json`, but a partial install can leave them
 * unresolvable. Webpack then logs "Module not found" on every route
 * compilation. `applyOptionalLedgerAliases` turns an unresolvable entry into an
 * empty module instead, which the wallet adapter detects at runtime and
 * reports as "Ledger support is unavailable".
 */
export const OPTIONAL_LEDGER_MODULES = [
  "@ledgerhq/hw-transport-webhid",
  "@ledgerhq/hw-app-str",
] as const;

export type FileExists = (filePath: string) => boolean;

export interface WebpackResolveConfig {
  modules?: string[];
  alias?: Record<string, unknown>;
}

export function isResolvableFrom(
  request: string,
  searchPaths: readonly string[],
  exists: FileExists = fs.existsSync
): boolean {
  const segments = request.split("/");
  return searchPaths.some((entry) => {
    const base = path.isAbsolute(entry)
      ? entry
      : path.resolve(process.cwd(), entry);
    return exists(path.join(base, ...segments, "package.json"));
  });
}

export function applyOptionalLedgerAliases(
  resolveConfig: WebpackResolveConfig,
  exists: FileExists = fs.existsSync
): void {
  const searchPaths = resolveConfig.modules ?? [];
  for (const id of OPTIONAL_LEDGER_MODULES) {
    if (!isResolvableFrom(id, searchPaths, exists)) {
      resolveConfig.alias = { ...resolveConfig.alias, [id]: false };
    }
  }
}
