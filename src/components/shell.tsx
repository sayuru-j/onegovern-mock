import { useEffect, useMemo, useState, type ComponentType, type SVGProps } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ArchiveBoxXMarkIcon,
  ArrowLeftIcon,
  BuildingOffice2Icon,
  ChartPieIcon,
  ClipboardDocumentCheckIcon,
  ClockIcon,
  Cog6ToothIcon,
  DocumentChartBarIcon,
  DocumentDuplicateIcon,
  DocumentMagnifyingGlassIcon,
  EyeIcon,
  FolderIcon,
  GlobeAltIcon,
  HeartIcon,
  KeyIcon,
  MagnifyingGlassIcon,
  PauseCircleIcon,
  QueueListIcon,
  ServerStackIcon,
  SignalIcon,
  UserGroupIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";
import {
  BellIcon,
  CircleStackIcon,
  ClipboardDocumentCheckIcon as ClipboardSolidIcon,
  Cog6ToothIcon as CogSolidIcon,
  DocumentChartBarIcon as ReportsSolidIcon,
  ShieldCheckIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/solid";
import { TENANT_CHOICES, useApp } from "@/context/AppContext";
import { cn } from "@/lib/cn";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
type Tab = { to: string; label: string; icon: Icon; end?: boolean };
type Section = { id: string; dock: string; label: string; to: string; icon: Icon; tabs: Tab[] };

const SECTIONS: Section[] = [
  { id: "home", dock: "Home", label: "Overview", to: "/", icon: Squares2X2Icon, tabs: [{ to: "/", label: "Overview", icon: Squares2X2Icon, end: true }] },
  {
    id: "access", dock: "Access", label: "Access", to: "/access", icon: ShieldCheckIcon,
    tabs: [
      { to: "/access", label: "Risk summary", icon: ShieldCheckIcon, end: true },
      { to: "/access/users", label: "Users", icon: UsersIcon },
      { to: "/access/groups", label: "Groups", icon: UserGroupIcon },
      { to: "/access/sites", label: "Sites", icon: BuildingOffice2Icon },
      { to: "/access/mirror", label: "Mirror", icon: DocumentDuplicateIcon },
      { to: "/access/trail", label: "Trail", icon: ClockIcon },
      { to: "/access/lens", label: "Lens", icon: MagnifyingGlassIcon },
      { to: "/access/sweep", label: "Sweep", icon: ArchiveBoxXMarkIcon },
      { to: "/access/outsider", label: "Outsider", icon: GlobeAltIcon },
      { to: "/access/exposure", label: "Exposure", icon: EyeIcon },
    ],
  },
  {
    id: "data", dock: "Data", label: "Data", to: "/data", icon: CircleStackIcon,
    tabs: [
      { to: "/data", label: "Content Overview", icon: ChartPieIcon, end: true },
      { to: "/data/activity", label: "Activity Explorer", icon: QueueListIcon },
      { to: "/data/files", label: "File Intelligence", icon: DocumentMagnifyingGlassIcon },
      { to: "/data/inactivity", label: "Inactivity Explorer", icon: PauseCircleIcon },
      { to: "/data/storage", label: "Storage Insights", icon: ServerStackIcon },
      { to: "/data/policies", label: "Policies", icon: ClipboardDocumentCheckIcon },
    ],
  },
  {
    id: "govern", dock: "Govern", label: "Govern", to: "/govern/reviews", icon: ClipboardSolidIcon,
    tabs: [
      { to: "/govern/reviews", label: "Access reviews", icon: ClipboardDocumentCheckIcon },
      { to: "/govern/provisioning", label: "Provisioning", icon: FolderIcon },
      { to: "/govern/lifecycle", label: "Lifecycle", icon: HeartIcon },
      { to: "/govern/alerts", label: "Alerts", icon: BellIcon },
      { to: "/govern/roles", label: "Roles", icon: KeyIcon },
    ],
  },
  { id: "reports", dock: "Reports", label: "Reports", to: "/reports", icon: ReportsSolidIcon, tabs: [{ to: "/reports", label: "Reports", icon: DocumentChartBarIcon, end: true }] },
  {
    id: "settings", dock: "Settings", label: "Admin", to: "/settings", icon: CogSolidIcon,
    tabs: [
      { to: "/settings", label: "Settings", icon: Cog6ToothIcon, end: true },
      { to: "/settings/tenants", label: "Tenants", icon: BuildingOffice2Icon },
      { to: "/settings/data-status", label: "Data Status", icon: SignalIcon },
    ],
  },
];

function sectionFor(pathname: string): Section {
  if (pathname.startsWith("/access")) return SECTIONS[1];
  if (pathname.startsWith("/data")) return SECTIONS[2];
  if (pathname.startsWith("/govern")) return SECTIONS[3];
  if (pathname.startsWith("/reports")) return SECTIONS[4];
  if (pathname.startsWith("/settings")) return SECTIONS[5];
  return SECTIONS[0];
}

function pageTitle(pathname: string, section: Section): string {
  const tabs = [...section.tabs].sort((a, b) => b.to.length - a.to.length);
  const hit = tabs.find((tab) => (tab.end ? pathname === tab.to : pathname === tab.to || pathname.startsWith(`${tab.to}/`)));
  if (pathname.startsWith("/access/users/") && pathname !== "/access/users") return "User";
  if (pathname.startsWith("/access/groups/") && pathname !== "/access/groups") return "Group";
  if (pathname.startsWith("/access/sites/") && pathname !== "/access/sites") return "Site";
  if (pathname.startsWith("/govern/reviews/") && pathname !== "/govern/reviews") return "Review";
  return hit?.label ?? section.label;
}

export function Shell() {
  const app = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const section = sectionFor(location.pathname);
  const page = pageTitle(location.pathname, section);
  const [palette, setPalette] = useState(false);
  const [query, setQuery] = useState("");
  const [bellOpen, setBellOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const openAlerts = app.alerts.filter((alert) => !alert.acknowledged);

  useEffect(() => {
    setBellOpen(false);
    setAccountOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pages = SECTIONS.flatMap((item) => item.tabs).filter((tab) => !q || tab.label.toLowerCase().includes(q)).slice(0, 6);
    const people = app.users.filter((user) => !user.deleted && (!q || `${user.displayName} ${user.email}`.toLowerCase().includes(q))).slice(0, 5);
    const groups = app.groups.filter((group) => !q || group.name.toLowerCase().includes(q)).slice(0, 4);
    const sites = app.sites.filter((site) => !q || site.name.toLowerCase().includes(q)).slice(0, 4);
    return { pages, people, groups, sites };
  }, [query, app.users, app.groups, app.sites]);

  const go = (to: string) => {
    setPalette(false);
    setQuery("");
    navigate(to);
  };

  return (
    <div className="og-frame">
      <header className="og-header">
        <div className="og-brand" role="img" aria-label="OneGovern">
          <span className="og-mark" aria-hidden><i /><i /><i /></span>
          <strong className="og-wordmark">One<span>Govern</span></strong>
        </div>
        <button type="button" className="og-back" aria-label="Back" disabled={location.pathname === "/"} onClick={() => navigate(-1)}>
          <ArrowLeftIcon width={16} height={16} />
        </button>
        <nav className="og-crumb" aria-label="Current location">
          <button type="button" onClick={() => navigate("/")}>{app.tenant.name}</button>
          <span aria-hidden>›</span>
          {section.id !== "home" && (
            <>
              <button type="button" onClick={() => navigate(section.to)}>{section.label}</button>
              <span aria-hidden>›</span>
            </>
          )}
          <strong>{page}</strong>
        </nav>
        <div className="og-header-actions">
          <button type="button" className="og-icon-btn" aria-label="Search" title="Search (Ctrl K)" onClick={() => setPalette(true)}>
            <MagnifyingGlassIcon width={16} height={16} />
          </button>
          <div className="relative">
            <button type="button" className="og-icon-btn" aria-label="Notifications" aria-expanded={bellOpen} onClick={() => { setBellOpen((value) => !value); setAccountOpen(false); }}>
              <BellIcon width={16} height={16} />
            </button>
            {openAlerts.length > 0 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--bad)] px-1 text-[10px] text-white">{openAlerts.length}</span>}
            {bellOpen && (
              <div className="og-menu" role="dialog" aria-label="Notifications">
                <div className="border-b border-line px-4 py-3 text-sm font-semibold">Notifications</div>
                {app.alerts.slice(0, 5).map((alert) => (
                  <button key={alert.id} className="block w-full px-4 py-2 text-left text-sm hover:bg-sunken" onClick={() => { setBellOpen(false); navigate(alert.href); }}>
                    <span className="font-medium">{alert.title}</span>
                    <span className="block text-xs text-muted">{alert.acknowledged ? "Acknowledged" : alert.severity}</span>
                  </button>
                ))}
                {app.alerts.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted">You're all caught up.</p>}
              </div>
            )}
          </div>
          <div className="relative">
            <button type="button" className="og-avatar" aria-label={`Account menu for ${app.actor.displayName}`} aria-expanded={accountOpen} onClick={() => { setAccountOpen((value) => !value); setBellOpen(false); }}>
              {app.actor.displayName.split(" ").slice(0, 2).map((part) => part[0]).join("")}
            </button>
            {accountOpen && (
              <div className="og-menu" role="menu">
                <div className="border-b border-line px-4 py-4">
                  <div className="text-lg font-bold">{app.actor.displayName}</div>
                  <div className="text-xs text-muted">{app.tenant.name}</div>
                  <div className="text-xs text-muted">{app.actor.email}</div>
                </div>
                <div className="border-b border-line px-4 py-3 text-sm">
                  <div className="mb-1 text-xs font-semibold text-muted">Tenant</div>
                  {TENANT_CHOICES.map((choice) => (
                    <button key={choice.id} className="block w-full py-1 text-left hover:text-brand" onClick={() => app.setTenantId(choice.id)}>
                      {choice.name}{choice.id === app.tenantId ? " · current" : ""}
                    </button>
                  ))}
                </div>
                <div className="border-b border-line px-4 py-3 text-sm">
                  <div className="mb-1 text-xs font-semibold text-muted">Appearance</div>
                  <button className="mr-2" onClick={() => { setAccountOpen(false); app.setTheme(app.theme === "dark" ? "light" : "dark"); }}>{app.theme === "dark" ? "Use light theme" : "Use dark theme"}</button>
                </div>
                <div className="px-4 py-3 text-sm">
                  <div className="mb-1 text-xs font-semibold text-muted">Preview as</div>
                  {(["governance-admin", "auditor", "site-owner"] as const).map((role) => (
                    <label key={role} className="mt-1 flex items-center gap-2">
                      <input type="radio" name="role" checked={app.role === role} onChange={() => app.setRole(role)} />
                      {role === "governance-admin" ? "Governance admin" : role === "auditor" ? "Auditor" : "Site owner"}
                    </label>
                  ))}
                  <button className="mt-2 block text-brand" onClick={() => { setAccountOpen(false); navigate("/settings"); }}>Settings</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>
      <div className="og-appshell">
        <nav className="og-dock" aria-label="OneGovern navigation">
          {SECTIONS.map((item) => (
            <span key={item.id} className="contents">
              {item.id === "settings" && <span className="og-dock-divider" />}
              <button type="button" className="og-dock-item" data-active={section.id === item.id ? "true" : "false"} title={item.label} onClick={() => navigate(item.to)}>
                <item.icon width={20} height={20} />
                <span>{item.dock}</span>
              </button>
            </span>
          ))}
        </nav>
        {section.tabs.length > 1 && (
          <nav className="og-tabs" aria-label={`${section.label} pages`}>
            {section.tabs.map((tab) => (
              <NavLink key={tab.to} to={tab.to} end={tab.end} title={tab.label} className={({ isActive }) => cn(isActive && "is-on")}>
                <tab.icon width={16} height={16} />
                <span>{tab.label}</span>
              </NavLink>
            ))}
          </nav>
        )}
        <main className="og-main">
          <Outlet />
        </main>
      </div>
      {app.toast && <div role="status" className="fixed bottom-4 right-4 z-[70] max-w-sm rounded-xl border border-line bg-elev px-4 py-3 text-sm shadow-card">{app.toast}</div>}
      {palette && (
        <div className="fixed inset-0 z-50 grid place-items-start bg-[#071014]/40 px-4 pt-[12vh]" onMouseDown={() => setPalette(false)}>
          <div className="og-card w-full max-w-xl overflow-hidden" role="dialog" aria-label="Search" onMouseDown={(event) => event.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-line px-3">
              <MagnifyingGlassIcon width={16} height={16} className="text-muted" />
              <input autoFocus className="h-12 w-full bg-transparent text-sm outline-none" placeholder="Search people, sites, groups and pages" value={query} onChange={(event) => setQuery(event.target.value)} />
            </div>
            <div className="max-h-[60vh] overflow-auto p-2">
              {results.pages.map((tab) => (
                <button key={tab.to} className="flex w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-sunken" onClick={() => go(tab.to)}>{tab.label}</button>
              ))}
              {results.people.map((person) => (
                <button key={person.id} className="block w-full rounded-lg px-2 py-2 text-left hover:bg-sunken" onClick={() => go(`/access/users/${person.id}`)}>
                  <span className="text-sm">{person.displayName}</span>
                  <span className="block text-xs text-muted">{person.email}</span>
                </button>
              ))}
              {results.groups.map((group) => (
                <button key={group.id} className="block w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-sunken" onClick={() => go(`/access/groups/${group.id}`)}>{group.name}</button>
              ))}
              {results.sites.map((site) => (
                <button key={site.id} className="block w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-sunken" onClick={() => go(`/access/sites/${site.id}`)}>{site.name}</button>
              ))}
              {query && results.pages.length + results.people.length + results.groups.length + results.sites.length === 0 && (
                <p className="px-2 py-6 text-center text-sm text-muted">Nothing matches “{query}”.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function blockedReason(allowed: boolean) {
  return allowed ? undefined : "Your preview role cannot do this. Switch to Governance admin.";
}
