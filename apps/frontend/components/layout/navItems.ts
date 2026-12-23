import {
  AnalyticsIcon,
  ApprovalsHistoryIcon,
  ApprovalsIcon,
  ApprovalsPendingIcon,
  DelegationsIcon,
  HomeIcon,
  OrdersIcon,
  SettingsIcon,
  TrackingIcon,
  WalletIcon,
  type IconComponent,
} from "@delegolabs/ui";

/** Shared primary navigation items for the sidebar and mobile nav. */
/** Single navigation entry used by the app shell. */
export interface NavItem {
  /** Key under the "nav" namespace in messages/*.json */
  labelKey:
    | "dashboard"
    | "delegations"
    | "orders"
    | "approvals"
    | "approvalsPending"
    | "approvalsHistory"
    | "tracking"
    | "analytics"
    | "wallet"
    | "settings"
    | "merchantDashboard"
    | "merchantCatalog"
    | "merchantOrders"
    | "merchantInventory"
    | "merchantPayouts"
    | "merchantSettings";
  href: string;
  /** Design-system icon rendered beside the label. */
  icon: IconComponent;
  /**
   * Which live counter to render inside the link (#780). Only one item carries
   * a badge today; the indirection keeps the shells from growing a per-item
   * conditional when the next one needs one.
   */
  badge?: "pendingApprovals";
  /** Section group for organizing related nav items */
  section?: "buyer" | "merchant";
}

/** Canonical navigation items for the main application shell. */
export const navItems: NavItem[] = [
  { labelKey: "dashboard", href: "/", icon: HomeIcon, section: "buyer" },
  { labelKey: "delegations", href: "/delegations", icon: DelegationsIcon, section: "buyer" },
  { labelKey: "orders", href: "/orders", icon: OrdersIcon, section: "buyer" },
  { labelKey: "approvals", href: "/approvals", icon: ApprovalsIcon, section: "buyer" },
  {
    labelKey: "approvalsPending",
    href: "/approvals/pending",
    icon: ApprovalsPendingIcon,
    badge: "pendingApprovals",
    section: "buyer",
  },
  {
    labelKey: "approvalsHistory",
    href: "/approvals/history",
    icon: ApprovalsHistoryIcon,
    section: "buyer",
  },
  { labelKey: "tracking", href: "/tracking", icon: TrackingIcon, section: "buyer" },
  { labelKey: "analytics", href: "/analytics", icon: AnalyticsIcon, section: "buyer" },
  { labelKey: "wallet", href: "/wallet", icon: WalletIcon, section: "buyer" },
  { labelKey: "settings", href: "/settings", icon: SettingsIcon, section: "buyer" },
];

/**
 * Merchant mode navigation items. These are dynamically shown/hidden based on
 * user role or mode switcher preference.
 */
export const merchantNavItems: NavItem[] = [
  { labelKey: "merchantDashboard", href: "/merchant", icon: HomeIcon, section: "merchant" },
  { labelKey: "merchantCatalog", href: "/merchant/catalog", icon: OrdersIcon, section: "merchant" },
  { labelKey: "merchantOrders", href: "/merchant/orders", icon: OrdersIcon, section: "merchant" },
  { labelKey: "merchantInventory", href: "/merchant/inventory", icon: OrdersIcon, section: "merchant" },
  { labelKey: "merchantPayouts", href: "/merchant/payouts", icon: WalletIcon, section: "merchant" },
  { labelKey: "merchantSettings", href: "/merchant/settings", icon: SettingsIcon, section: "merchant" },
];

/**
 * Props for the responsive floating action button that gives buyers instant
 * access to the AI assistant from any page on mobile screens.
 */
export interface FabButtonProps {
  /** Number of unread proposals surfaced as a badge on the FAB. */
  unreadProposalsCount: number;
  /** Invoked when the buyer taps the FAB to launch the assistant. */
  onClick(): void;
}

/** Href the FAB navigates to when launching the AI assistant. */
export const fabAssistantHref = "/assistant";

/**
 * The nav item whose href best matches `pathname` — longest prefix wins, so a
 * nested route like `/approvals/history` activates its own entry rather than
 * also lighting up the `/approvals` parent. Returns `null` when nothing matches.
 */
export function activeNavHref(
  pathname: string,
  items: NavItem[] = navItems
): string | null {
  let best: string | null = null;
  for (const item of items) {
    const matches =
      item.href === "/"
        ? pathname === "/"
        : pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (matches && (best === null || item.href.length > best.length)) {
      best = item.href;
    }
  }
  return best;
}

/**
 * Formats the unread proposals count for the FAB badge, capping the display at
 * "99+" so the badge stays compact on small screens. Returns `null` when there
 * is nothing unread so the badge can be hidden entirely.
 */
export function formatFabBadgeCount(
  unreadProposalsCount: number
): string | null {
  if (!Number.isFinite(unreadProposalsCount) || unreadProposalsCount <= 0) {
    return null;
  }
  const count = Math.floor(unreadProposalsCount);
  return count > 99 ? "99+" : String(count);
}

/**
 * Whether the FAB should animate its entrance. On mobile the FAB reveals once
 * the buyer scrolls past `threshold` pixels, keeping the initial viewport clear.
 */
export function shouldRevealFab(scrollY: number, threshold = 120): boolean {
  return Number.isFinite(scrollY) && scrollY > threshold;
}
