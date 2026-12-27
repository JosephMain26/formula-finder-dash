import {
  BarChart3, Briefcase, Building2, CalendarClock, FileText, HardHat, Home, MessageSquare,
  Receipt, Settings, Sparkles, Upload, Users, Wallet, Wrench, type LucideIcon,
} from "lucide-react";

/** Pages reachable from the phone/tablet menu. */
export type NavPath =
  | "/" | "/jobs" | "/schedule" | "/billing" | "/expenses" | "/clients" | "/companies" | "/dispatch"
  | "/reports" | "/databoard" | "/technicians" | "/installers" | "/upload" | "/settings";

export type NavItem = { to: NavPath; label: string; icon: LucideIcon };

export type NavAccess = { isAdmin: boolean; can: (key: string) => boolean };

type Rule = NavItem & { tab: boolean; show: (a: NavAccess) => boolean };

const everyone = () => true;
const adminOnly = (a: NavAccess) => a.isAdmin;

// Same visibility rules as the desktop header: Jobs and Schedule for everyone,
// DataBoard by permission, Settings for everyone (non-admins only get their Notifications there),
// everything else for admins.
const RULES: Rule[] = [
  { to: "/", label: "Jobs", icon: Home, tab: true, show: everyone },
  { to: "/schedule", label: "Schedule", icon: CalendarClock, tab: true, show: everyone },
  { to: "/billing", label: "Billing", icon: Receipt, tab: true, show: adminOnly },
  { to: "/expenses", label: "Expenses", icon: Wallet, tab: false, show: adminOnly },
  { to: "/clients", label: "Clients", icon: Users, tab: false, show: adminOnly },
  { to: "/companies", label: "Companies", icon: Building2, tab: false, show: adminOnly },
  { to: "/dispatch", label: "Dispatch", icon: MessageSquare, tab: false, show: adminOnly },
  { to: "/reports", label: "Reports", icon: FileText, tab: false, show: adminOnly },
  { to: "/databoard", label: "Databoard", icon: BarChart3, tab: false, show: (a) => a.can("databoard.view") },
  { to: "/technicians", label: "Technicians", icon: Wrench, tab: false, show: adminOnly },
  { to: "/installers", label: "Installers", icon: HardHat, tab: false, show: adminOnly },
  { to: "/upload", label: "Upload", icon: Upload, tab: false, show: adminOnly },
  { to: "/settings", label: "Settings", icon: Settings, tab: false, show: everyone },
];

// The desktop sidebar, top to bottom. Same pages and the same rules as the header buttons it replaced.
const SIDEBAR: (NavItem & { show: (a: NavAccess) => boolean })[] = [
  { to: "/", label: "Home", icon: Home, show: everyone },
  { to: "/jobs", label: "Jobs", icon: Briefcase, show: everyone },
  { to: "/schedule", label: "Schedule", icon: CalendarClock, show: everyone },
  { to: "/databoard", label: "DataBoard", icon: BarChart3, show: (a) => a.can("databoard.view") },
  { to: "/billing", label: "Billing", icon: Receipt, show: adminOnly },
  { to: "/dispatch", label: "Messages", icon: MessageSquare, show: adminOnly },
  { to: "/expenses", label: "Expenses", icon: Wallet, show: adminOnly },
  { to: "/reports", label: "Reports", icon: FileText, show: adminOnly },
  { to: "/settings", label: "Settings", icon: Settings, show: everyone },
];

/** Pages in the desktop sidebar for one user. */
export function sidebarNav(access: NavAccess): NavItem[] {
  return SIDEBAR.filter((r) => r.show(access)).map(({ to, label, icon }) => ({ to, label, icon }));
}

/** Shortcuts behind the round + button, in display order. */
export type QuickActionKey = "parse" | "job" | "invoice" | "estimate";
export type QuickAction = { key: QuickActionKey; label: string; icon: LucideIcon };

// Parse message and New job are on the Jobs page for every role; estimates and invoices
// belong to Billing, which is admins only.
const ACTIONS: (QuickAction & { show: (a: NavAccess) => boolean })[] = [
  { key: "parse", label: "Parse message", icon: Sparkles, show: everyone },
  { key: "job", label: "New job", icon: Briefcase, show: everyone },
  { key: "invoice", label: "New invoice", icon: Receipt, show: adminOnly },
  { key: "estimate", label: "New estimate", icon: FileText, show: adminOnly },
];

/** The + actions one user is allowed to use. */
export function quickActions(access: NavAccess): QuickAction[] {
  return ACTIONS.filter((a) => a.show(access)).map(({ key, label, icon }) => ({ key, label, icon }));
}

/** Bottom-bar tabs, the pages behind "More" and the + actions for one user. */
export function mobileNav(access: NavAccess): { tabs: NavItem[]; more: NavItem[]; actions: QuickAction[] } {
  const visible = RULES.filter((r) => r.show(access));
  const tabs: NavItem[] = visible.filter((r) => r.tab);
  const more: NavItem[] = visible.filter((r) => !r.tab);
  const actions = quickActions(access);
  // The bar holds five slots: the tabs, the + button (when the user has any action) and More.
  const maxTabs = actions.length > 0 ? 3 : 4;
  // Roles with few tabs get their remaining pages promoted onto the bar.
  while (tabs.length < maxTabs && more.length > 0) {
    const next = more.shift();
    if (next) tabs.push(next);
  }
  const strip = ({ to, label, icon }: NavItem): NavItem => ({ to, label, icon });
  return { tabs: tabs.map(strip), more: more.map(strip), actions };
}

/** Whether a page counts as the current one for highlighting. */
export function isActivePath(pathname: string, to: NavPath): boolean {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(`${to}/`);
}
