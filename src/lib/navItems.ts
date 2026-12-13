import {
  BarChart3, Building2, CalendarClock, FileText, HardHat, Home, MessageSquare,
  Receipt, Settings, Upload, Users, Wallet, Wrench, type LucideIcon,
} from "lucide-react";

/** Pages reachable from the phone/tablet menu. */
export type NavPath =
  | "/" | "/schedule" | "/billing" | "/expenses" | "/clients" | "/companies" | "/dispatch"
  | "/reports" | "/databoard" | "/technicians" | "/installers" | "/upload" | "/settings";

export type NavItem = { to: NavPath; label: string; icon: LucideIcon };

export type NavAccess = { isAdmin: boolean; can: (key: string) => boolean };

type Rule = NavItem & { tab: boolean; show: (a: NavAccess) => boolean };

const everyone = () => true;
const adminOnly = (a: NavAccess) => a.isAdmin;

// Same visibility rules as the desktop header: Jobs and Schedule for everyone,
// DataBoard by permission, everything else for admins.
const RULES: Rule[] = [
  { to: "/", label: "Jobs", icon: Home, tab: true, show: everyone },
  { to: "/schedule", label: "Schedule", icon: CalendarClock, tab: true, show: everyone },
  { to: "/billing", label: "Billing", icon: Receipt, tab: true, show: adminOnly },
  { to: "/expenses", label: "Expenses", icon: Wallet, tab: true, show: adminOnly },
  { to: "/clients", label: "Clients", icon: Users, tab: false, show: adminOnly },
  { to: "/companies", label: "Companies", icon: Building2, tab: false, show: adminOnly },
  { to: "/dispatch", label: "Dispatch", icon: MessageSquare, tab: false, show: adminOnly },
  { to: "/reports", label: "Reports", icon: FileText, tab: false, show: adminOnly },
  { to: "/databoard", label: "Databoard", icon: BarChart3, tab: false, show: (a) => a.can("databoard.view") },
  { to: "/technicians", label: "Technicians", icon: Wrench, tab: false, show: adminOnly },
  { to: "/installers", label: "Installers", icon: HardHat, tab: false, show: adminOnly },
  { to: "/upload", label: "Upload", icon: Upload, tab: false, show: adminOnly },
  { to: "/settings", label: "Settings", icon: Settings, tab: false, show: adminOnly },
];

const MAX_TABS = 4;

/** Bottom-bar tabs and the pages behind "More" for one user. */
export function mobileNav(access: NavAccess): { tabs: NavItem[]; more: NavItem[] } {
  const visible = RULES.filter((r) => r.show(access));
  const tabs: NavItem[] = visible.filter((r) => r.tab);
  const more: NavItem[] = visible.filter((r) => !r.tab);
  // Roles with few tabs get their remaining pages promoted onto the bar.
  while (tabs.length < MAX_TABS && more.length > 0) {
    const next = more.shift();
    if (next) tabs.push(next);
  }
  const strip = ({ to, label, icon }: NavItem): NavItem => ({ to, label, icon });
  return { tabs: tabs.map(strip), more: more.map(strip) };
}

/** Whether a page counts as the current one for highlighting. */
export function isActivePath(pathname: string, to: NavPath): boolean {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(`${to}/`);
}
