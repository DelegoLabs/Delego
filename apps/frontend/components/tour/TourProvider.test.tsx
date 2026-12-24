import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TourProvider, useTour } from "./TourProvider";
import { ConsentBanner } from "../consent/ConsentBanner";
import {
  CONSENT_PREFERENCES_STORAGE_KEY,
  acceptAllConsent,
  acceptEssentialOnlyConsent,
  resetConsentForTesting,
} from "../../lib/consent";

const GLOBALS_CSS = path.join(process.cwd(), "styles/globals.css");

/** jsdom has no ResizeObserver; the overlay only needs a no-op observer. */
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function TourLauncher() {
  const { start } = useTour();
  return (
    <button type="button" onClick={start}>
      Open tour
    </button>
  );
}

function renderTour() {
  return render(
    <TourProvider>
      <h1>Delego home</h1>
      <TourLauncher />
    </TourProvider>
  );
}

async function openWelcomeStep() {
  const user = userEvent.setup();
  renderTour();
  await user.click(screen.getByRole("button", { name: "Open tour" }));
  return screen.findByRole("dialog");
}

beforeEach(() => {
  localStorage.clear();
  // Disable auto-start so each test controls when the tour opens.
  localStorage.setItem("delego_tour_dismissed", "true");
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("TourProvider welcome step (#1301)", () => {
  it("renders the welcome dialog through theme-aware classes", async () => {
    const dialog = await openWelcomeStep();

    expect(dialog.className).toContain("tour-popover");
    expect(dialog.getAttribute("data-placement")).toBe("bottom");

    const counter = dialog.querySelector(".tour-step-counter");
    expect(counter?.textContent).toBe("1 / 5");
    expect(dialog.querySelector(".tour-title")?.textContent).toBe(
      "Welcome to Delego"
    );
    expect(dialog.querySelector(".tour-body")?.textContent).toMatch(
      /command centre/
    );
    expect(dialog.querySelector("button.tour-next")?.textContent).toBe("Next");
    expect(dialog.querySelector("button.tour-skip")?.textContent).toBe(
      "Skip tour"
    );
  });

  it("leaves surface and text colours to the theme stylesheet", async () => {
    const dialog = await openWelcomeStep();

    expect(dialog.style.background).toBe("");
    expect(dialog.style.color).toBe("");
    expect(dialog.style.boxShadow).toBe("");
    expect(dialog.querySelector<HTMLElement>(".tour-title")?.style.color).toBe(
      ""
    );
  });

  it("styling rules reference theme variables rather than fixed colours", () => {
    const css = fs.readFileSync(GLOBALS_CSS, "utf8");
    const popover = readDeclarations(css, ".tour-popover");
    const title = readDeclarations(css, ".tour-title");
    const body = readDeclarations(css, ".tour-body");
    const next = readDeclarations(css, ".tour-next");

    expect(popover.background).toContain("var(--color-bg-card)");
    expect(popover.color).toContain("var(--color-text-primary)");
    expect(popover.border).toContain("var(--color-border-subtle)");
    expect(title.color).toContain("var(--color-text-primary)");
    expect(body.color).toContain("var(--color-text-secondary)");
    expect(next.background).toContain("var(--color-accent)");
    expect(next.color).toContain("var(--color-accent-contrast)");
  });

  it.each([
    ["light", ":root", []],
    ["dark", '[data-theme="dark"]', []],
    ["high contrast", '[data-high-contrast="true"]', []],
    [
      "dark high contrast",
      '[data-theme="dark"]',
      [
        '[data-high-contrast="true"]',
        '[data-theme="dark"][data-high-contrast="true"]',
      ],
    ],
  ])("keeps tour text readable in %s mode", (_label, baseSelector, extra) => {
    const tokens = buildTokens(baseSelector, extra as string[]);

    expectContrast(tokens, "--color-bg-card", "--color-text-primary");
    expectContrast(tokens, "--color-bg-card", "--color-text-secondary");
    expectContrast(tokens, "--color-bg-card", "--color-text-tertiary");
    expectContrast(tokens, "--color-accent", "--color-accent-contrast");
  });
});

describe("TourProvider consent deferral (#1443)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    resetConsentForTesting();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("defers auto-starting the tour while ConsentBanner is visible on initial visit", () => {
    render(
      <>
        <ConsentBanner />
        <TourProvider>
          <h1>Delego home</h1>
        </TourProvider>
      </>
    );

    expect(
      screen.getByRole("region", { name: "Privacy preferences" })
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1500);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("starts the tour after the user dismisses ConsentBanner", () => {
    render(
      <>
        <ConsentBanner />
        <TourProvider>
          <h1>Delego home</h1>
        </TourProvider>
      </>
    );

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Essential only" }));
    expect(
      screen.queryByRole("region", { name: "Privacy preferences" })
    ).toBeNull();

    act(() => {
      vi.advanceTimersByTime(600);
    });

    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("starts the tour when consent is recorded in another tab", () => {
    render(
      <TourProvider>
        <h1>Delego home</h1>
      </TourProvider>
    );

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.queryByRole("dialog")).toBeNull();

    act(() => {
      localStorage.setItem(
        CONSENT_PREFERENCES_STORAGE_KEY,
        JSON.stringify({
          essential: true,
          productAnalytics: true,
          marketing: true,
        })
      );
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: CONSENT_PREFERENCES_STORAGE_KEY,
        })
      );
      vi.advanceTimersByTime(600);
    });

    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("auto-starts immediately after the settle delay when consent was already chosen", () => {
    acceptAllConsent();

    render(
      <TourProvider>
        <h1>Delego home</h1>
      </TourProvider>
    );

    expect(screen.queryByRole("dialog")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(600);
    });

    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("does not re-open the tour after consent if the user manually opened and dismissed it", () => {
    renderTour();

    fireEvent.click(screen.getByRole("button", { name: "Open tour" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Skip tour" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    act(() => {
      acceptEssentialOnlyConsent();
      vi.advanceTimersByTime(1000);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// CSS token helpers
// ---------------------------------------------------------------------------

type Tokens = Record<string, string>;

function readDeclarations(css: string, selector: string): Tokens {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const body = (
    css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))?.[1] ?? ""
  ).replace(/\/\*[\s\S]*?\*\//g, "");
  const declarations: Tokens = {};
  for (const declaration of body.split(";")) {
    const separator = declaration.indexOf(":");
    if (separator === -1) continue;
    const name = declaration.slice(0, separator).trim();
    if (name) declarations[name] = declaration.slice(separator + 1).trim();
  }
  return declarations;
}

function readTokens(css: string, selector: string): Tokens {
  return Object.fromEntries(
    Object.entries(readDeclarations(css, selector)).filter(([name]) =>
      name.startsWith("--")
    )
  );
}

function buildTokens(baseSelector: string, extraSelectors: string[]): Tokens {
  const css = fs.readFileSync(GLOBALS_CSS, "utf8");
  return [":root", baseSelector, ...extraSelectors].reduce(
    (tokens, selector) => ({ ...tokens, ...readTokens(css, selector) }),
    {} as Tokens
  );
}

function resolveToken(tokens: Tokens, name: string, depth = 0): string {
  const raw = tokens[name];
  if (!raw) throw new Error(`Missing CSS token ${name}`);
  const reference = raw.match(/^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/);
  if (!reference) return raw;
  try {
    return resolveToken(tokens, reference[1], depth + 1);
  } catch {
    if (reference[2]) return reference[2];
    throw new Error(`Unresolvable CSS token ${name}`);
  }
}

function parseColor(value: string): [number, number, number] {
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const digits =
      hex[1].length === 3
        ? hex[1]
            .split("")
            .map((digit) => digit + digit)
            .join("")
        : hex[1];
    return [
      Number.parseInt(digits.slice(0, 2), 16),
      Number.parseInt(digits.slice(2, 4), 16),
      Number.parseInt(digits.slice(4, 6), 16),
    ];
  }
  const rgb = value.match(/^rgba?\(([^)]+)\)$/i);
  if (rgb) {
    const [r, g, b] = rgb[1].split(",").map((part) => Number.parseFloat(part));
    return [r, g, b];
  }
  throw new Error(`Unsupported colour ${value}`);
}

function luminance([r, g, b]: [number, number, number]): number {
  const channel = (value: number) => {
    const scaled = value / 255;
    return scaled <= 0.03928
      ? scaled / 12.92
      : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(foreground: string, background: string): number {
  const foregroundLuminance = luminance(parseColor(foreground));
  const backgroundLuminance = luminance(parseColor(background));
  const [lighter, darker] =
    foregroundLuminance > backgroundLuminance
      ? [foregroundLuminance, backgroundLuminance]
      : [backgroundLuminance, foregroundLuminance];
  return (lighter + 0.05) / (darker + 0.05);
}

function expectContrast(
  tokens: Tokens,
  background: string,
  foreground: string
) {
  const ratio = contrastRatio(
    resolveToken(tokens, foreground),
    resolveToken(tokens, background)
  );
  // WCAG 2.1 AA for normal-size text.
  expect(ratio >= 4.5, `${foreground} on ${background} measured ${ratio}`).toBe(
    true
  );
}
