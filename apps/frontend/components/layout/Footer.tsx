"use client";

import { useTranslations } from "next-intl";
import { LocaleSelector } from "./LocaleSelector";
import { LocalePreferenceProvider } from "./LocalePreferenceProvider";

/**
 * Application footer (Issue #1). Hosts the global locale switcher so the
 * language can be changed from anywhere without a trip to settings.
 *
 * The footer wraps the selector in a `LocalePreferenceProvider` so the
 * preference context is always available (even if the footer is rendered
 * outside the app layout) and the selected locale is applied globally.
 * Locale state is owned by the provider, never duplicated here.
 */
export function Footer() {
  const t = useTranslations("footer");
  const year = new Date().getFullYear();

  return (
    <footer className="app-footer">
      <p className="app-footer-copy">{t("copyright", { year })}</p>
      <nav className="app-footer-links" aria-label={t("navigationLabel")}>
        <a href="https://delego.app/privacy">{t("privacy")}</a>
        <a href="https://delego.app/terms">{t("terms")}</a>
        <a href="https://status.delego.app">{t("status")}</a>
      </nav>
      <LocalePreferenceProvider>
        <LocaleSelector />
      </LocalePreferenceProvider>
    </footer>
  );
}