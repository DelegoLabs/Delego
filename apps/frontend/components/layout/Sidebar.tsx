"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { activeNavHref, navItems, merchantNavItems } from "./navItems";
import { NavPendingBadge } from "./NavPendingBadge";
import { useTour } from "../tour/TourProvider";
import { useDataSaver } from "../../hooks/useDataSaver";

/**
 * Desktop sidebar navigation.
 * Hidden below the mobile breakpoint (see `.sidebar` rules in globals.css),
 * where navigation is provided by the Header + MobileNav pair instead.
 */
export function Sidebar() {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const tApp = useTranslations("app");
  const { start } = useTour();
  const { reducedModeActive } = useDataSaver();

  // Check if currently in merchant section
  const isInMerchant = pathname.startsWith("/merchant");

  return (
    <aside className="sidebar" aria-label={t("primaryNavigation")}>
      <a href="#app-content" className="skip-link focus-visible-ring">
        {t("skipToContent")}
      </a>
      <p className="sidebar-brand">{tApp("brand")}</p>
      <nav>
        <ul className="nav-list">
          {navItems.map((item) => {
            const isActive = item.href === activeNavHref(pathname);
            const NavIcon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  // Primary nav: a small, fixed set of always-visible
                  // destinations, so eager viewport prefetch is worth the
                  // bandwidth (docs/architecture/prefetch-policy.md, #621).
                  prefetch={reducedModeActive ? false : true}
                  className={`nav-link focus-visible-ring${isActive ? " active" : ""}`}
                  aria-current={isActive ? "page" : undefined}
                  data-nav={item.labelKey}
                >
                  <span className="nav-icon" aria-hidden="true">
                    <NavIcon size={18} />
                  </span>
                  {t(item.labelKey)}
                  {item.badge === "pendingApprovals" && <NavPendingBadge />}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Merchant Section */}
      <nav style={{ marginTop: "1.5rem", paddingTop: "1rem", borderTop: "1px solid var(--color-border, #e5e7eb)" }}>
        <p style={{ margin: "0 0.75rem 0.75rem", fontSize: "0.75rem", fontWeight: 600, color: "var(--color-text-muted, #6b7280)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
          {t("merchantSection")}
        </p>
        <ul className="nav-list">
          {merchantNavItems.map((item) => {
            const isActive = item.href === activeNavHref(pathname, merchantNavItems);
            const NavIcon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  prefetch={reducedModeActive ? false : true}
                  className={`nav-link focus-visible-ring${isActive ? " active" : ""}`}
                  aria-current={isActive ? "page" : undefined}
                  data-nav={item.labelKey}
                >
                  <span className="nav-icon" aria-hidden="true">
                    <NavIcon size={18} />
                  </span>
                  {t(item.labelKey)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Help section — replay tour (#637) */}
      <div style={{ marginTop: "auto", padding: "1rem 0.5rem 0.5rem" }}>
        <button
          type="button"
          onClick={start}
          className="focus-visible-ring"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            width: "100%",
            background: "none",
            border: "none",
            cursor: "pointer",
            padding: "0.5rem 0.75rem",
            borderRadius: "0.5rem",
            fontSize: "0.875rem",
            color: "var(--color-text-secondary, #4b5563)",
            textAlign: "left",
          }}
          aria-label="Replay product tour"
        >
          <span aria-hidden="true">🎯</span> Take the tour
        </button>
      </div>
    </aside>
  );
}
