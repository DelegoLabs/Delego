"use client";

import { SUPPORTED_LOCALES, type SupportedLocale } from "../../lib/localeConfig";
import { useLocalePreference } from "../../hooks/useLocalePreference";

/**
 * Footer locale switcher (Issue #1, #1365).
 *
 * A native `<select>` so keyboard interaction, screen-reader semantics and
 * mobile pickers work without bespoke ARIA. The choice is applied immediately
 * (no reload) via `useLocalePreference`, which persists the preference and
 * syncs `document.documentElement.lang` / `dir` on switch.
 *
 * Options display the native language name (e.g. `English`, `Deutsch`) with
 * the flag emoji, and the active locale is marked with `aria-current="true"`
 * plus a visual active class.
 */
export function LocaleSelector() {
  const { locale, setLocale } = useLocalePreference();

  const activeConfig = SUPPORTED_LOCALES.find(
    (config) => config.locale === locale,
  );

  return (
    <div className="locale-selector">
      <label htmlFor="locale-select" className="locale-selector-label">
        Language
      </label>
      <select
        id="locale-select"
        className="locale-selector-select focus-visible-ring"
        value={locale}
        onChange={(event) => setLocale(event.target.value as SupportedLocale)}
        aria-label="Select display language"
        aria-describedby="locale-select-active"
      >
        {SUPPORTED_LOCALES.map((config) => {
          const isActive = config.locale === locale;
          return (
            <option
              key={config.locale}
              value={config.locale}
              aria-current={isActive ? "true" : undefined}
              className={
                isActive
                  ? "locale-selector-option locale-selector-option-active"
                  : "locale-selector-option"
              }
            >
              {config.flagEmoji} {config.nativeName ?? config.languageName}
            </option>
          );
        })}
      </select>
      <span id="locale-select-active" className="locale-selector-active" aria-live="polite">
        {activeConfig
          ? `Active: ${activeConfig.flagEmoji} ${activeConfig.nativeName ?? activeConfig.languageName}`
          : ""}
      </span>
    </div>
  );
}