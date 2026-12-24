import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.resolve(__dirname, "globals.css"), "utf8");

function mediaBlocks(query: string): string[] {
  const blocks: string[] = [];
  let searchFrom = 0;

  for (;;) {
    const start = css.indexOf(query, searchFrom);
    if (start === -1) break;

    const open = css.indexOf("{", start);
    let depth = 0;
    let end = -1;
    for (let i = open; i < css.length; i++) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    expect(end, "unbalanced media query block").toBeGreaterThan(open);
    blocks.push(css.slice(open + 1, end));
    searchFrom = end + 1;
  }

  return blocks;
}

describe("mobile layout CSS", () => {
  it("reserves bottom-nav clearance without a later padding reset overriding it", () => {
    const mobileRules = mediaBlocks("@media (max-width: 768px)")
      .flatMap((block) =>
        [...block.matchAll(/\.app-content\s*\{([^}]*)\}/g)].map((m) => m[1])
      )
      .filter((body) => /\bpadding(?:-[a-z]+)?\s*:/.test(body));

    expect(mobileRules).toHaveLength(1);
    expect(mobileRules[0]).toContain(
      "calc(5rem + env(safe-area-inset-bottom, 0px))"
    );
  });
});
