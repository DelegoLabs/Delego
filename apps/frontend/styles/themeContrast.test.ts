import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.resolve(__dirname, "globals.css"), "utf8");

function ruleBody(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start, `missing rule ${selector}`).toBeGreaterThan(-1);
  const open = css.indexOf("{", start) + 1;
  return css.slice(open, css.indexOf("}", open));
}

function token(block: string, name: string): string {
  const match = block.match(new RegExp(`${name}:\\s*([^;]+);`));
  if (!match) throw new Error(`missing token ${name}`);
  return match[1].trim();
}

function luminance(hex: string): number {
  const value = hex.replace("#", "");
  const expanded =
    value.length === 3
      ? value
          .split("")
          .map((char) => char + char)
          .join("")
      : value;
  const channels = [0, 2, 4].map((offset) => {
    const channel = parseInt(expanded.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(foreground: string, background: string): number {
  const lighter = Math.max(luminance(foreground), luminance(background));
  const darker = Math.min(luminance(foreground), luminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

const THEMED_RULES = [
  ".confirm-dialog",
  ".confirm-dialog-description",
  ".storefront-cart-button",
  ".storefront-cart-badge",
  ".storefront-product-image-button",
  ".storefront-product-description",
  ".storefront-add-to-cart",
  ".storefront-details-toggle",
  ".storefront-skeleton",
  ".proposal-comparison-banner",
  ".proposal-offer",
  ".proposal-offer-merchant",
  ".proposal-offer-price",
  ".proposal-offer-shipping",
  ".proposal-offer-delivery",
];

describe("theme tokens for #1321 surfaces", () => {
  it.each(THEMED_RULES)(
    "%s uses design tokens, not literal colours",
    (selector) => {
      const body = ruleBody(selector);
      expect(body).toMatch(/var\(--color-/);
      expect(body).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    }
  );

  it("defines dark values for every token those rules rely on", () => {
    const darkStart = css.indexOf('[data-theme="dark"] {');
    expect(darkStart).toBeGreaterThan(-1);
    const dark = css.slice(darkStart, css.indexOf("}", darkStart));

    for (const name of [
      "--color-bg-surface",
      "--color-bg-subtle",
      "--color-text-primary",
      "--color-text-secondary",
      "--color-text-muted",
      "--color-border",
      "--color-accent",
      "--color-overlay",
    ]) {
      expect(dark).toContain(`${name}:`);
    }
  });

  it.each<[string, string]>([
    ["light", css.slice(0, css.indexOf('[data-theme="dark"]'))],
    [
      "dark",
      css.slice(
        css.indexOf('[data-theme="dark"] {'),
        css.indexOf("}", css.indexOf('[data-theme="dark"] {'))
      ),
    ],
  ])("keeps AA text contrast on %s surfaces", (_mode, block) => {
    const surface = token(block, "--color-bg-surface");
    for (const name of [
      "--color-text-primary",
      "--color-text-secondary",
      "--color-text-muted",
    ]) {
      expect(contrast(token(block, name), surface)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("theme tokens for shared UI highlights (#1438, #1439)", () => {
  it.each([
    ["light", ":root"],
    ["dark", '[data-theme="dark"]'],
    ["high contrast", '[data-high-contrast="true"]'],
    [
      "dark high contrast",
      '[data-theme="dark"][data-high-contrast="true"]',
    ],
  ])("keeps AA highlight contrast in %s mode", (_mode, selector) => {
    const block = ruleBody(selector);
    const pairs: Array<[string, string]> = [
      ["--color-highlight-text", "--color-highlight-bg"],
      ["--color-highlight-badge-text", "--color-highlight-badge-bg"],
      ["--color-highlight-icon-text", "--color-highlight-icon-bg"],
    ];

    for (const [foreground, background] of pairs) {
      expect(
        contrast(token(block, foreground), token(block, background))
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
