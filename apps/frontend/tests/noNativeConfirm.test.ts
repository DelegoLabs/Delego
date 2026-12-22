import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const APP_ROOT = path.resolve(__dirname, "..");

const CONFIRMATION_FLOWS = [
  "components/network/NetworkToggle.tsx",
  "components/delegations/DelegationWizard.tsx",
  "app/delegations/[id]/page.tsx",
];

describe("native confirmation removal (#1329)", () => {
  it.each(CONFIRMATION_FLOWS)("%s routes through ConfirmDialog", (file) => {
    const source = readFileSync(path.join(APP_ROOT, file), "utf8");
    expect(source).not.toMatch(/window\.confirm\s*\(/);
    expect(source).toMatch(/ConfirmDialog/);
  });
});
