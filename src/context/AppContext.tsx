import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getTenant, tenants } from "@/data/tenants";
import { NOW } from "@/data/metrics";
import type {
  AlertItem,
  AlertRule,
  AppRole,
  AuditEvent,
  Campaign,
  Connector,
  ExposureItem,
  GovernedFile,
  Group,
  MirrorRun,
  Policy,
  ProvRequest,
  ReportRun,
  Site,
  Tenant,
  User,
} from "@/data/types";

export interface Schedule {
  id: string;
  name: string;
  cadence: "Daily" | "Weekly" | "Monthly";
  target: string;
}

interface Store {
  users: User[];
  groups: Group[];
  sites: Site[];
  files: GovernedFile[];
  policies: Policy[];
  campaigns: Campaign[];
  requests: ProvRequest[];
  alerts: AlertItem[];
  alertRules: AlertRule[];
  exposure: ExposureItem[];
  mirrorRuns: MirrorRun[];
  trail: AuditEvent[];
  reportRuns: ReportRun[];
  connectors: Connector[];
  liveRemoval: boolean;
  breakGlassIds: string[];
  lastSweepRun: string;
  schedules: Schedule[];
}

export interface Notifications {
  email: boolean;
  teams: boolean;
  digest: "off" | "daily" | "weekly";
  risk: boolean;
  reviews: boolean;
}

type Action = "danger" | "mutate" | "review" | "export" | "provision";

interface AppValue extends Store {
  tenant: Tenant;
  tenantId: string;
  setTenantId: (id: string) => void;
  role: AppRole;
  setRole: (role: AppRole) => void;
  theme: "light" | "dark";
  setTheme: (theme: "light" | "dark") => void;
  threshold: number;
  setThreshold: (days: number) => void;
  notifications: Notifications;
  setNotifications: (next: Partial<Notifications>) => void;
  hiddenKpis: string[];
  toggleKpi: (id: string) => void;
  toasts: ToastRecord[];
  notify: (message: string | ToastInput) => void;
  dismissToast: (id: string) => void;
  markAllAlertsRead: () => void;
  actor: User;
  can: (action: Action) => boolean;
  blockUser: (id: string) => void;
  deleteUser: (id: string) => void;
  restoreUser: (id: string) => void;
  addGroupMember: (groupId: string, userId: string) => void;
  removeGroupMember: (groupId: string, userId: string) => void;
  setGroupOwners: (groupId: string, ownerIds: string[]) => void;
  setGroupVisibility: (groupId: string, visibility: "Private" | "Public") => void;
  setSiteSharing: (siteId: string, sharing: Site["sharing"]) => void;
  grantSiteAccess: (siteId: string, userId: string) => void;
  assignOwner: (siteId: string, userId: string) => void;
  applyMirror: (run: MirrorRun, trailEvent?: AuditEvent) => void;
  undoMirror: (id: string) => void;
  togglePolicy: (id: string) => void;
  decideReview: (campaignId: string, itemId: string, decision: "approve" | "revoke") => void;
  setRequestStatus: (id: string, status: ProvRequest["status"]) => void;
  ackAlert: (id: string) => void;
  toggleRule: (id: string) => void;
  retryConnector: (id: string) => void;
  retryReport: (id: string) => void;
  addReport: (run: ReportRun) => void;
  finishReport: (id: string, rows: number) => void;
  removeExposure: (id: string) => void;
  setLiveRemoval: (enabled: boolean) => void;
  addBreakGlass: (userId: string) => void;
  removeBreakGlass: (userId: string) => void;
  markSweepRun: () => void;
  addSchedule: (schedule: Schedule) => void;
}

const AppContext = createContext<AppValue | null>(null);

export interface ToastInput {
  message: string;
  variant?: "success" | "info" | "warning" | "danger";
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
}

export interface ToastRecord extends Required<Pick<ToastInput, "message" | "variant">> {
  id: string;
  actionLabel?: string;
  onAction?: () => void;
  duration: number;
}

function snapshot(tenant: Tenant): Store {
  return {
    users: structuredClone(tenant.users),
    groups: structuredClone(tenant.groups),
    sites: structuredClone(tenant.sites),
    files: structuredClone(tenant.files),
    policies: structuredClone(tenant.policies),
    campaigns: structuredClone(tenant.campaigns),
    requests: structuredClone(tenant.requests),
    alerts: structuredClone(tenant.alerts),
    alertRules: structuredClone(tenant.alertRules),
    exposure: structuredClone(tenant.exposure),
    mirrorRuns: structuredClone(tenant.mirrorRuns),
    trail: [],
    reportRuns: structuredClone(tenant.reportRuns),
    connectors: structuredClone(tenant.connectors),
    liveRemoval: false,
    breakGlassIds: [...tenant.breakGlassIds],
    lastSweepRun: tenant.scans.sweep,
    schedules: [],
  };
}

function readStorage<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  const value = localStorage.getItem(key);
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [tenantId, setTenantIdState] = useState(() => readStorage("og-tenant", "harborline", ["harborline", "northwind"]));
  const [role, setRoleState] = useState<AppRole>(() => readStorage("og-role", "governance-admin", ["governance-admin", "auditor", "site-owner"]));
  const [theme, setThemeState] = useState<"light" | "dark">(() => {
    const next = readStorage("og-theme", "light", ["light", "dark"]);
    document.documentElement.classList.toggle("dark", next === "dark");
    return next;
  });
  const [threshold, setThresholdState] = useState(() => {
    const stored = Number(localStorage.getItem("og-threshold"));
    return [30, 60, 90, 180].includes(stored) ? stored : 90;
  });
  const [notifications, setNotificationsState] = useState<Notifications>({ email: true, teams: true, digest: "weekly", risk: true, reviews: true });
  const [hiddenKpis, setHiddenKpis] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const [store, setStore] = useState<Store>(() => snapshot(getTenant(tenantId)));
  const pushToast = (input: string | ToastInput) => {
    const next: ToastRecord = typeof input === "string"
      ? { id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, message: input, variant: "success", duration: 4200 }
      : { id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, variant: input.variant ?? "success", duration: input.duration ?? 4200, message: input.message, actionLabel: input.actionLabel, onAction: input.onAction };
    setToasts((current) => [...current, next].slice(-4));
  };
  const dismissToast = (id: string) => setToasts((current) => current.filter((item) => item.id !== id));

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("og-theme", theme);
  }, [theme]);

  const tenant = getTenant(tenantId);

  const setTenantId = (id: string) => {
    setTenantIdState(id);
    localStorage.setItem("og-tenant", id);
    setStore(snapshot(getTenant(id)));
    pushToast({ message: `Switched to ${getTenant(id).name}`, variant: "info" });
  };

  const value = useMemo<AppValue>(() => {
    const actor = store.users.find((user) => user.key === "governance") ?? store.users[0];
    const can = (action: Action) => {
      if (role === "governance-admin") return true;
      if (action === "export") return true;
      if (role === "site-owner" && (action === "review" || action === "provision")) return true;
      return false;
    };
    const notify = pushToast;
    return {
      ...store,
      tenant,
      tenantId,
      setTenantId,
      role,
      setRole: (next) => {
        setRoleState(next);
        localStorage.setItem("og-role", next);
        notify(`Previewing as ${next === "governance-admin" ? "Governance admin" : next === "auditor" ? "Auditor" : "Site owner"}.`);
      },
      theme,
      setTheme: setThemeState,
      threshold,
      setThreshold: (days) => {
        if (!can("mutate")) {
          notify("Only a governance admin can change the inactive threshold.");
          return;
        }
        setThresholdState(days);
        localStorage.setItem("og-threshold", String(days));
        notify(`Inactive people are now anyone quiet for ${days} days. Cold files stay at 180 days.`);
      },
      notifications,
      setNotifications: (next) => setNotificationsState((current) => ({ ...current, ...next })),
      hiddenKpis,
      toggleKpi: (id) => setHiddenKpis((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id])),
      toasts,
      notify,
      dismissToast,
      markAllAlertsRead: () => setStore((current) => ({ ...current, alerts: current.alerts.map((alert) => ({ ...alert, acknowledged: true })) })),
      actor,
      can,
      blockUser: (id) => {
        setStore((current) => ({
          ...current,
          users: current.users.map((user) => (user.id === id ? { ...user, signIn: user.signIn === "blocked" ? "allowed" : "blocked" } : user)),
        }));
      },
      deleteUser: (id) => setStore((current) => ({ ...current, users: current.users.map((user) => (user.id === id ? { ...user, deleted: true, signIn: "blocked" } : user)) })),
      restoreUser: (id) => setStore((current) => ({ ...current, users: current.users.map((user) => (user.id === id ? { ...user, deleted: false } : user)) })),
      addGroupMember: (groupId, userId) =>
        setStore((current) => ({
          ...current,
          groups: current.groups.map((group) => (group.id === groupId && !group.memberIds.includes(userId) ? { ...group, memberIds: [...group.memberIds, userId] } : group)),
          users: current.users.map((user) => (user.id === userId && !user.groupIds.includes(groupId) ? { ...user, groupIds: [...user.groupIds, groupId] } : user)),
        })),
      removeGroupMember: (groupId, userId) =>
        setStore((current) => ({
          ...current,
          groups: current.groups.map((group) =>
            group.id === groupId
              ? { ...group, memberIds: group.memberIds.filter((memberId) => memberId !== userId), ownerIds: group.ownerIds.filter((ownerId) => ownerId !== userId) }
              : group,
          ),
          users: current.users.map((user) => (user.id === userId ? { ...user, groupIds: user.groupIds.filter((id) => id !== groupId) } : user)),
        })),
      setGroupOwners: (groupId, ownerIds) =>
        setStore((current) => ({
          ...current,
          groups: current.groups.map((group) =>
            group.id === groupId ? { ...group, ownerIds, memberIds: [...new Set([...group.memberIds, ...ownerIds])] } : group,
          ),
        })),
      setGroupVisibility: (groupId, visibility) =>
        setStore((current) => ({ ...current, groups: current.groups.map((group) => (group.id === groupId ? { ...group, visibility } : group)) })),
      setSiteSharing: (siteId, sharing) => setStore((current) => ({ ...current, sites: current.sites.map((site) => (site.id === siteId ? { ...site, sharing } : site)) })),
      grantSiteAccess: (siteId, userId) =>
        setStore((current) => ({
          ...current,
          sites: current.sites.map((site) => {
            if (site.id !== siteId) return site;
            const person = current.users.find((user) => user.id === userId);
            if (!person || site.permissions.some((permission) => permission.name === person.displayName && permission.via === "Direct")) return site;
            return {
              ...site,
              counts: { ...site.counts, users: site.counts.users + 1 },
              permissions: [...site.permissions, { id: `grant-${userId}-${siteId}`, name: person.displayName, principalType: "User", role: "Edit", via: "Direct" }],
            };
          }),
        })),
      assignOwner: (siteId, userId) =>
        setStore((current) => ({
          ...current,
          sites: current.sites.map((site) => {
            if (site.id !== siteId) return site;
            const person = current.users.find((user) => user.id === userId);
            return {
              ...site,
              primaryAdminId: userId,
              lifecycle: { ...site.lifecycle, ownerId: userId, workspaceReview: person ? `Owner assigned to ${person.displayName}.` : site.lifecycle.workspaceReview },
              permissions: person && !site.permissions.some((permission) => permission.via === "Primary admin")
                ? [{ id: `${site.id}-admin`, name: person.displayName, principalType: "User" as const, role: "Full control", via: "Primary admin" }, ...site.permissions.filter((permission) => permission.via !== "Site members group")]
                : site.permissions,
            };
          }),
        })),
      applyMirror: (run, trailEvent) => setStore((current) => ({
        ...current,
        mirrorRuns: [run, ...current.mirrorRuns.filter((item) => item.id !== run.id)],
        trail: trailEvent ? [trailEvent, ...current.trail] : current.trail,
        alerts: [{
          id: `al-${run.id}`,
          ruleId: "ar-preview",
          title: run.outcome === "Rolled back" ? "Mirror rolled back" : `Mirror ${run.outcome.toLowerCase()}`,
          detail: `${run.source} → ${run.targets.join(", ")}. ${run.grants} grants. ${run.mode}.`,
          at: run.at,
          severity: run.outcome === "Failed" || run.outcome === "Partial" ? "High" : "Medium",
          href: "/access/mirror",
          acknowledged: false,
        }, ...current.alerts.filter((alert) => alert.id !== `al-${run.id}`)],
      })),
      undoMirror: (id) => setStore((current) => {
        const run = current.mirrorRuns.find((item) => item.id === id);
        if (!run) return current;
        const at = NOW;
        return {
          ...current,
          mirrorRuns: current.mirrorRuns.map((item) => (item.id === id ? { ...item, outcome: "Rolled back" } : item)),
          trail: [{
            id: `ev-undo-${id}`,
            at,
            operation: "Rolled back mirror",
            category: "permission",
            actorId: null,
            actorName: "You",
            objectName: run.source,
            objectNote: run.targets.join(", "),
            siteId: null,
            siteName: "Tenant",
            detail: `Undo of mirror ${id}.`,
          }, ...current.trail],
          alerts: [{
            id: `al-undo-${id}`,
            ruleId: "ar-preview",
            title: "Mirror rolled back",
            detail: `${run.source} was restored for ${run.targets.join(", ")}.`,
            at,
            severity: "Medium",
            href: "/access/trail",
            acknowledged: false,
          }, ...current.alerts],
        };
      }),
      togglePolicy: (id) => setStore((current) => ({ ...current, policies: current.policies.map((policy) => (policy.id === id ? { ...policy, enabled: !policy.enabled } : policy)) })),
      decideReview: (campaignId, itemId, decision) =>
        setStore((current) => ({
          ...current,
          campaigns: current.campaigns.map((campaign) =>
            campaign.id === campaignId
              ? { ...campaign, items: campaign.items.map((item) => (item.id === itemId ? { ...item, decision, note: decision === "approve" ? "Access kept." : "Marked to revoke." } : item)) }
              : campaign,
          ),
        })),
      setRequestStatus: (id, status) => setStore((current) => ({ ...current, requests: current.requests.map((request) => (request.id === id ? { ...request, status } : request)) })),
      ackAlert: (id) => setStore((current) => ({ ...current, alerts: current.alerts.map((alert) => (alert.id === id ? { ...alert, acknowledged: true } : alert)) })),
      toggleRule: (id) => setStore((current) => ({ ...current, alertRules: current.alertRules.map((rule) => (rule.id === id ? { ...rule, enabled: !rule.enabled } : rule)) })),
      retryConnector: (id) =>
        setStore((current) => ({
          ...current,
          connectors: current.connectors.map((connector) =>
            connector.id === id
              ? { ...connector, status: "healthy", lastSuccess: NOW, lagMinutes: 1, records: "Labels current", detail: "Labels are current after the retry." }
              : connector,
          ),
        })),
      retryReport: (id) =>
        setStore((current) => ({
          ...current,
          reportRuns: current.reportRuns.map((run) =>
            run.id === id ? { ...run, status: "Succeeded", finishedAt: NOW, rows: 42, error: null } : run,
          ),
        })),
      addReport: (run) => setStore((current) => ({ ...current, reportRuns: [run, ...current.reportRuns] })),
      finishReport: (id, rows) =>
        setStore((current) => ({
          ...current,
          reportRuns: current.reportRuns.map((run) => (run.id === id ? { ...run, status: "Succeeded", finishedAt: NOW, rows, error: null } : run)),
        })),
      removeExposure: (id) =>
        setStore((current) => {
          const item = current.exposure.find((row) => row.id === id);
          return {
            ...current,
            exposure: current.exposure.filter((row) => row.id !== id),
            files: current.files.map((file) => (item?.fileId && file.id === item.fileId ? { ...file, shared: "Internal" } : file)),
          };
        }),
      setLiveRemoval: (enabled) => setStore((current) => ({ ...current, liveRemoval: enabled })),
      addBreakGlass: (userId) => setStore((current) => ({ ...current, breakGlassIds: current.breakGlassIds.includes(userId) ? current.breakGlassIds : [...current.breakGlassIds, userId] })),
      removeBreakGlass: (userId) => setStore((current) => ({ ...current, breakGlassIds: current.breakGlassIds.filter((id) => id !== userId) })),
      markSweepRun: () => setStore((current) => ({ ...current, lastSweepRun: NOW })),
      addSchedule: (schedule) => setStore((current) => ({ ...current, schedules: [schedule, ...current.schedules.filter((row) => row.name !== schedule.name)] })),
    };
    // setTenantId closes over latest getters via getTenant; store identity is the refresh trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, tenant, tenantId, role, theme, threshold, notifications, hiddenKpis, toasts]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}

export const TENANT_CHOICES = tenants.map((tenant) => ({ id: tenant.id, name: tenant.name, domain: tenant.domain, region: tenant.region }));
