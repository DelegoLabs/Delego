"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { activeNavHref, navItems, merchantNavItems } from "./navItems";
import { NavPendingBadge } from "./NavPendingBadge";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { FabButton } from "../agent/FabButton";
import { fetchUnreadProposalCount } from "../../lib/proposalUnreadCount";
import { isDemoMode } from "../../lib/demoMode";

export interface MobileNavProps {
  /** Whether the drawer is currently open */
  open: boolean;
  /** Called when the drawer requests to close (backdrop, close button, nav) */
  onClose: () => void;
}

/**
 * Off-canvas navigation drawer for small screens.
 * Rendered by the Header, which owns the open/close state.
 */
export function MobileNav({ open, onClose }: MobileNavProps) {
  const pathname = usePathname();
  const panelRef = useRef<HTMLDivElement>(null);
  const [fabVisible, setFabVisible] = useState(false);
  const [unreadProposalsCount, setUnreadProposalsCount] = useState(0);
  const t = useTranslations("nav");
  const tApp = useTranslations("app");

  // Escape closes the drawer; the trap then restores focus to the hamburger
  // button that opened it (#752).
  useFocusTrap({ containerRef: panelRef, isActive: open, onEscape: onClose });

  // Lock body scroll while the drawer covers the viewport.
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  // Reveal the FAB once the user scrolls past the fold.
  useEffect(() => {
    const onScroll = () => {
      setFabVisible(window.scrollY > 120);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Poll for unread proposal count; replace with real data source when wired.
  useEffect(() => {
    if (isDemoMode()) return;

    let cancelled = false;
    const controller = new AbortController();
    const load = async () => {
      const count = await fetchUnreadProposalCount({
        signal: controller.signal,
      });
      if (!cancelled && count !== null) {
        setUnreadProposalsCount(count);
      }
    };
    void load();
    const id = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(id);
    };
  }, []);

  return (
    <>
      <div
        className={`mobile-nav-overlay${open ? " open" : ""}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        className={`mobile-nav-panel${open ? " open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={t("primaryNavigation")}
        aria-hidden={!open}
        tabIndex={-1}
      >
        <div className="mobile-nav-header">
          <span className="sidebar-brand" style={{ margin: 0, padding: 0 }}>
            {tApp("brand")}
          </span>
          <button
            type="button"
            className="mobile-nav-close"
            onClick={onClose}
            aria-label={t("closeMenu")}
            tabIndex={open ? 0 : -1}
          >
            ×
          </button>
        </div>
        <a
          href="#app-content"
          className="focus-visible-ring skip-to-content"
          onClick={onClose}
          tabIndex={open ? 0 : -1}
        >
          {t("skipToContent")}
        </a>
        <nav>
          <ul className="nav-list">
            {navItems.map((item) => {
              const isActive = item.href === activeNavHref(pathname);
              const NavIcon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    // Same policy as the desktop Sidebar — see #621.
                    prefetch={true}
                    className={`nav-link focus-visible-ring${isActive ? " active" : ""}`}
                    aria-current={isActive ? "page" : undefined}
                    onClick={onClose}
                    tabIndex={open ? 0 : -1}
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
                    prefetch={true}
                    className={`nav-link focus-visible-ring${isActive ? " active" : ""}`}
                    aria-current={isActive ? "page" : undefined}
                    onClick={onClose}
                    tabIndex={open ? 0 : -1}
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
      </div>
      <FabButton
        unreadProposalsCount={unreadProposalsCount}
        onClick={() => {
          onClose();
          window.dispatchEvent(new CustomEvent("open-agent"));
        }}
        className={fabVisible ? "fab-visible" : "fab-hidden"}
      />
    </>
  );
}
