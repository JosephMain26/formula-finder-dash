/**
 * Push notification types and the single rule for who may receive each one.
 * Pure: used by the Settings page, the server sender and the tests.
 */
export const NOTIFICATION_KINDS = [
  "estimate_approved",
  "quote_followup",
  "incoming_message",
  "automation_alert",
  "price_change",
  "job_reminder",
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

type TypeInfo = {
  label: string;
  description: string;
  /** Set when the type exposes cost, message or billing data: only admins and managers may ever get it. */
  lockedReason?: string;
};

export const NOTIFICATION_TYPES: Record<NotificationKind, TypeInfo> = {
  estimate_approved: {
    label: "Estimate approved",
    description: "A client signed and approved an estimate.",
    lockedReason: "Shows billing details",
  },
  quote_followup: { label: "Quote follow-up", description: "A quote is due for a follow-up." },
  incoming_message: {
    label: "Incoming message",
    description: "A new text or WhatsApp message arrived.",
    lockedReason: "Shows message content",
  },
  automation_alert: { label: "Automation alert", description: "An automation created an alert." },
  price_change: {
    label: "Supplier price change",
    description: "A supplier invoice has products whose price changed.",
    lockedReason: "Shows supplier cost data",
  },
  job_reminder: { label: "Job reminder", description: "A scheduled job is coming up." },
};

/** user_preferences key holding one person's own switches. */
export const NOTIFICATION_PREFS_KEY = "notifications";
/** app_settings key holding the per-role switches (admin-only writes). */
export const ROLE_CONTROLS_KEY = "notification_role_controls";

export type NotificationPrefs = Partial<Record<NotificationKind, boolean>>;
export type RoleControls = Record<string, NotificationPrefs>;

/** Roles that may be allowed every type and are not limited to their own jobs. */
const FULL_ROLES = ["admin", "manager"];

export function isNotificationKind(v: unknown): v is NotificationKind {
  return typeof v === "string" && (NOTIFICATION_KINDS as readonly string[]).includes(v);
}

/** The reason a type can never be switched on for this role, or null when it can. */
export function lockedReason(role: string, kind: NotificationKind): string | null {
  if (FULL_ROLES.includes(role)) return null;
  return NOTIFICATION_TYPES[kind].lockedReason ?? null;
}

/** Whether one role is allowed a type. Admin: always. Manager: on unless switched off. Others: off unless switched on. */
export function roleAllows(role: string, kind: NotificationKind, controls: RoleControls): boolean {
  if (role === "admin") return true;
  if (lockedReason(role, kind)) return false;
  const v = controls[role]?.[kind];
  return role === "manager" ? v !== false : v === true;
}

/**
 * What a person with these roles may receive for a type (union of their roles):
 * "all" through an admin/manager role, "own" (only jobs assigned to them) through any other role, or "none".
 */
export function receiveScope(roles: readonly string[], kind: NotificationKind, controls: RoleControls): "all" | "own" | "none" {
  const list = roles.length > 0 ? roles : ["user"];
  if (list.some((r) => FULL_ROLES.includes(r) && roleAllows(r, kind, controls))) return "all";
  if (list.some((r) => roleAllows(r, kind, controls))) return "own";
  return "none";
}

/** The types a person sees a personal switch for. */
export function controllableKinds(roles: readonly string[], controls: RoleControls): NotificationKind[] {
  return NOTIFICATION_KINDS.filter((k) => receiveScope(roles, k, controls) !== "none");
}

/** The whole rule: role permission, then the person's own switch (default on), then job ownership. */
export function mayReceive(input: {
  roles: readonly string[];
  kind: NotificationKind;
  controls: RoleControls;
  prefs?: NotificationPrefs | null;
  /** True when the notification is about a job assigned to this person. */
  ownsJob: boolean;
}): boolean {
  const scope = receiveScope(input.roles, input.kind, input.controls);
  if (scope === "none") return false;
  if (input.prefs?.[input.kind] === false) return false;
  return scope === "all" || input.ownsJob;
}

function cleanSwitches(raw: unknown): NotificationPrefs {
  const out: NotificationPrefs = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const k of NOTIFICATION_KINDS) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === "boolean") out[k] = v;
  }
  return out;
}

/** Stored personal switches, with anything unexpected dropped. */
export function sanitizePrefs(raw: unknown): NotificationPrefs {
  return cleanSwitches(raw);
}

/** Stored role switches, with anything unexpected dropped. */
export function sanitizeRoleControls(raw: unknown): RoleControls {
  const out: RoleControls = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [role, v] of Object.entries(raw as Record<string, unknown>)) {
    if (role && role !== "admin") out[role] = cleanSwitches(v);
  }
  return out;
}

/** Where tapping a notification leads. Job alerts open that job on the home page. */
export function notificationUrl(kind: NotificationKind, jobId?: string | null): string {
  if (kind === "price_change") return "/expenses";
  if (kind === "incoming_message") return "/dispatch";
  return jobId ? `/?job=${encodeURIComponent(jobId)}` : "/";
}

/** Push services are only ever reached over https. */
export function isHttpsEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
