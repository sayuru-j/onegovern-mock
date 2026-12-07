import type { ActivityClass, FileSummary, Group, Site, User } from "./types";

/** Frozen clock so the demo does not drift. Matches the review date. */
export const NOW = "2026-12-07T11:33:00Z";
export const RANGE_START = "2026-11-07";
export const RANGE_END = "2026-12-07";

export const HOT_DAYS = 30;
export const INACTIVE_PERSON_DAYS = 90;
export const COLD_DAYS = 180;
export const NEVER_MIN_AGE_DAYS = 30;

export const COLD_DEFINITION =
  "Cold means no recorded access for 180 days. That includes files last opened more than 180 days ago and files that were never accessed and are older than 180 days.";

export const INACTIVE_FILE_DEFINITION =
  "Inactive files have had no recorded access for 90 days. Cold files are included. This is separate from the inactive-people threshold in Settings.";

export const NEVER_DEFINITION =
  "Never accessed means no recorded access, and the file is at least 30 days old.";

export function daysBetween(fromIso: string, toIso = NOW) {
  const ms = Date.parse(toIso) - Date.parse(fromIso);
  return Math.floor(ms / 86_400_000);
}

export function personInactive(user: { lastSignIn: string | null; created: string }, threshold: number) {
  return daysBetween(user.lastSignIn ?? user.created) >= threshold;
}

export function classifyFile(lastAccess: string | null, created: string): ActivityClass {
  if (!lastAccess) return daysBetween(created) >= NEVER_MIN_AGE_DAYS ? "never" : "hot";
  const idle = daysBetween(lastAccess);
  if (idle <= HOT_DAYS) return "hot";
  if (idle <= INACTIVE_PERSON_DAYS) return "warm";
  if (idle <= COLD_DAYS) return "cool";
  return "cold";
}

export function countsAsCold(lastAccess: string | null, created: string) {
  const klass = classifyFile(lastAccess, created);
  if (klass === "cold") return true;
  return klass === "never" && daysBetween(created) >= COLD_DAYS;
}

export interface FileSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

export function fileBreakdown(summary: FileSummary) {
  const neverYoung = summary.neverAccessed - summary.neverOlderThanCold;
  const cold = summary.coldWithAccess + summary.neverOlderThanCold;
  const inactive = summary.cool + summary.coldWithAccess + summary.neverAccessed;
  const slices: FileSlice[] = [
    { id: "hot", label: "Hot · accessed in 30 days", value: summary.hot, color: "#0e6b66" },
    { id: "warm", label: "Warm · 31–90 days", value: summary.warm, color: "#3d9a90" },
    { id: "cool", label: "Cool · 91–180 days", value: summary.cool, color: "#d7a441" },
    { id: "cold-access", label: "Cold · last access over 180 days ago", value: summary.coldWithAccess, color: "#185fa5" },
    { id: "never-old", label: "Never accessed · older than 180 days (also cold)", value: summary.neverOlderThanCold, color: "#6d28d9" },
    { id: "never-young", label: "Never accessed · 30–180 days old", value: neverYoung, color: "#8aa0aa" },
  ];
  const sum = slices.reduce((total, slice) => total + slice.value, 0);
  if (sum !== summary.totalFiles) {
    throw new Error(`File inventory does not add up: ${sum} vs ${summary.totalFiles}`);
  }
  if (summary.neverOlderThanCold > summary.neverAccessed) {
    throw new Error("Never-accessed cold files exceed never-accessed files");
  }
  if (summary.indexProcessed !== summary.totalFiles || summary.indexStatus !== "completed") {
    throw new Error("Inactivity index is not complete");
  }
  const avgKb = (summary.totalStorageGb * 1024 * 1024) / summary.totalFiles;
  return { slices, cold, inactive, neverYoung, sum, avgKb };
}

export function userStats(users: User[], threshold: number) {
  const live = users.filter((user) => !user.deleted);
  const inactive = live.filter((user) => personInactive(user, threshold));
  return {
    total: live.length,
    external: live.filter((user) => user.kind === "guest").length,
    licensed: live.filter((user) => user.licensed).length,
    unlicensed: live.filter((user) => !user.licensed).length,
    inactive: inactive.length,
    inactiveGuests: inactive.filter((user) => user.kind === "guest").length,
    blocked: live.filter((user) => user.signIn === "blocked").length,
    service: live.filter((user) => user.kind === "service").length,
    admins: live.filter((user) => user.admin).length,
    deleted: users.filter((user) => user.deleted).length,
    recent: live.filter((user) => daysBetween(user.created) <= 30).length,
    allowed: live.filter((user) => user.signIn === "allowed").length,
  };
}

export type SweepReason = "Sign-in blocked" | "Deleted" | "Unresolved" | "Inactive";

export interface SweepRow {
  id: string;
  principal: string;
  email: string;
  userId: string | null;
  reason: SweepReason;
  accessCount: number;
  sites: string[];
  lastActivity: string | null;
  protected: boolean;
  detail: string;
}

export function sweepRows(users: User[], sites: Site[], breakGlassIds: string[], threshold: number, preset: "quick" | "standard" | "full"): SweepRow[] {
  const siteName = sites[0]?.name ?? "a site";
  const rows: SweepRow[] = [];
  for (const user of users) {
    if (user.kind === "service") continue;
    let reason: SweepReason | null = null;
    if (user.deleted) reason = "Deleted";
    else if (user.signIn === "blocked") reason = "Sign-in blocked";
    else if (personInactive(user, threshold) && (preset === "full" || user.kind === "guest" || !user.licensed)) {
      if (preset === "quick") reason = null;
      else reason = "Inactive";
    }
    if (!reason) continue;
    if (preset === "quick" && reason === "Inactive") continue;
    const protectedAccount = breakGlassIds.includes(user.id);
    const names = user.lens.slice(0, 3).map((grant) => grant.siteName);
    rows.push({
      id: `sweep-${user.id}`,
      principal: user.displayName,
      email: user.email,
      userId: user.id,
      reason,
      accessCount: Math.max(user.deleted ? 2 : 1, user.lens.length),
      sites: names.length ? names : [siteName],
      lastActivity: user.lastSignIn,
      protected: protectedAccount,
      detail: protectedAccount
        ? "On the break-glass allowlist. Live removal will skip this account."
        : user.deleted
          ? "The account is deleted and still has residual grants."
          : user.signIn === "blocked"
            ? "Sign-in is blocked and access is still in place."
            : `No sign-in for at least ${threshold} days, and access remains.`,
    });
  }
  rows.push({
    id: "sweep-unresolved",
    principal: "Unresolved principal",
    email: "No matching Entra ID account",
    userId: null,
    reason: "Unresolved",
    accessCount: 1,
    sites: [siteName],
    lastActivity: null,
    protected: false,
    detail: "A SharePoint principal has no matching account. The identifier is kept in the evidence export, not shown as the row name.",
  });
  return rows;
}

export function governanceScore(input: {
  users: User[];
  sites: Site[];
  groups: Group[];
  exposure: { scope: string }[];
  policies: { enabled: boolean }[];
  threshold: number;
  summary: FileSummary;
}) {
  const { cold } = fileBreakdown(input.summary);
  const stats = userStats(input.users, input.threshold);
  const stale = sweepRows(input.users, input.sites, [], input.threshold, "standard").filter((row) => !row.protected);
  const anon = input.exposure.filter((item) => item.scope === "Anonymous link").length;
  const broad = input.exposure.length;
  const ownerlessSites = input.sites.filter((site) => site.kind !== "onedrive" && !site.lifecycle.ownerId).length;
  const ownerlessGroups = input.groups.filter((group) => group.ownerIds.length === 0).length;
  const enabled = input.policies.filter((policy) => policy.enabled).length;
  const coldRatio = cold / input.summary.totalFiles;
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const access = clamp(100 - stale.length * 1.7);
  const external = clamp(100 - stats.inactiveGuests * 3.1 - broad * 0.7 - anon * 2.4);
  const lifecycle = clamp(100 - coldRatio * 48);
  const ownership = clamp(100 - ownerlessSites * 6 - ownerlessGroups * 3);
  const policy = clamp(38 + enabled * 8);
  const overall = clamp(access * 0.24 + external * 0.24 + lifecycle * 0.2 + ownership * 0.16 + policy * 0.16);
  return {
    overall,
    access,
    external,
    lifecycle,
    ownership,
    policy,
    stale: stale.length,
    inactiveGuests: stats.inactiveGuests,
    broad,
    anon,
    ownerlessSites,
    ownerlessGroups,
    cold,
  };
}

export function groupTypeLabel(type: string) {
  switch (type) {
    case "m365":
      return "Microsoft 365";
    case "mail-security":
      return "Mail-enabled security";
    case "distribution":
      return "Distribution";
    default:
      return "Security";
  }
}

export function siteKindLabel(kind: string) {
  switch (kind) {
    case "team":
      return "Microsoft Teams";
    case "m365":
      return "Microsoft 365 group";
    case "onedrive":
      return "OneDrive";
    default:
      return "SharePoint";
  }
}
