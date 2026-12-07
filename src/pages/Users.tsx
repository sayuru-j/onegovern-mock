import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CheckIcon, ClipboardDocumentIcon, MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { useApp } from "@/context/AppContext";
import { daysBetween, personInactive, userStats } from "@/data/metrics";
import type { User } from "@/data/types";
import { downloadCsv, downloadHtmlReport, formatGb, formatWhen, initials } from "@/lib/format";
import { blockedReason } from "@/components/shell";
import { Avatar, Badge, Button, ConfirmDialog, DangerZone, DataTable, DetailDrawer, Dialog, EmptyState, PageHeader, PageSkeleton, SavedViews, useViewLoad } from "@/components/kit";

const CATEGORIES: { id: string; label: string }[] = [
  { id: "all", label: "All" },
  { id: "admins", label: "Administrators" },
  { id: "deleted", label: "Deleted" },
  { id: "external", label: "External" },
  { id: "external-inactive", label: "External inactive" },
  { id: "inactive", label: "Inactive" },
  { id: "licensed", label: "Licensed" },
  { id: "recent", label: "Recently added" },
  { id: "allowed", label: "Sign-in allowed" },
  { id: "blocked", label: "Sign-in blocked" },
  { id: "unlicensed", label: "Unlicensed" },
  { id: "service", label: "Service accounts" },
];

function matches(user: User, category: string, threshold: number) {
  const inactive = personInactive(user, threshold);
  switch (category) {
    case "deleted": return user.deleted;
    case "admins": return user.admin && !user.deleted;
    case "external": return user.kind === "guest" && !user.deleted;
    case "external-inactive": return user.kind === "guest" && inactive && !user.deleted;
    case "inactive": return inactive && !user.deleted;
    case "licensed": return user.licensed && !user.deleted;
    case "recent": return !user.deleted && daysBetween(user.created) <= 30;
    case "allowed": return user.signIn === "allowed" && !user.deleted;
    case "blocked": return user.signIn === "blocked" && !user.deleted;
    case "unlicensed": return !user.licensed && !user.deleted;
    case "service": return user.kind === "service" && !user.deleted;
    default: return !user.deleted;
  }
}

export function UsersPage() {
  const app = useApp();
  const navigate = useNavigate();
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [hideService, setHideService] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"block" | "delete" | null>(null);
  const loading = useViewLoad(`${app.tenantId}-${category}`);
  const stats = userStats(app.users, app.threshold);
  const rows = useMemo(() => {
    return app.users.filter((user) => {
      if (hideService && user.kind === "service" && category !== "service") return false;
      if (!matches(user, category, app.threshold)) return false;
      const haystack = `${user.displayName} ${user.email} ${user.department} ${user.title}`.toLowerCase();
      return haystack.includes(query.trim().toLowerCase());
    });
  }, [app.users, app.threshold, category, query, hideService]);
  const noun = category === "all" && !hideService && !query ? "users" : "matching users";
  const picked = rows.filter((user) => selected.has(user.id));
  const one = picked.length === 1 ? picked[0] : app.users.find((user) => user.id === drawerId) ?? null;
  const drawer = app.users.find((user) => user.id === drawerId) ?? null;
  const exportRows = (list: User[]) => [
    ["Name", "Email", "Department", "Title", "Sign-in", "Type", "License", "Last sign-in"],
    ...list.map((user) => [user.displayName, user.email, user.department, user.title, user.signIn, user.kind, user.license, formatWhen(user.lastSignIn)]),
  ];
  const openUser = (user: User) => {
    setDrawerId(user.id);
    setSelected(new Set([user.id]));
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setDrawerId(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  if (loading) return <PageSkeleton />;
  const categoryLabel = CATEGORIES.find((item) => item.id === category)?.label ?? "All";
  return (
    <div className="space-y-3">
      <PageHeader
        compact
        eyebrow="AccessCTRL / Users"
        title="Users"
        description="Everyone in the tenant. Guests are shown by name and home email. Service accounts are badged and can be hidden. The count is the filtered total, not the page size."
        crumbs={[{ label: "Access", to: "/access" }, { label: "Users" }]}
      />
      <div className="og-kpi-strip" aria-label="User summary">
        <SummaryChip testId="metric-users" active={category === "all"} label="Total users" value={stats.total} onClick={() => setCategory("all")} />
        <SummaryChip active={category === "external"} label="External" value={stats.external} onClick={() => setCategory("external")} />
        <SummaryChip active={category === "unlicensed"} label="Unlicensed" value={stats.unlicensed} onClick={() => setCategory("unlicensed")} />
        <SummaryChip active={category === "licensed"} label="Licensed" value={stats.licensed} onClick={() => setCategory("licensed")} />
        <SummaryChip active={category === "inactive"} label={`Inactive ≥ ${app.threshold}d`} value={stats.inactive} onClick={() => setCategory("inactive")} />
      </div>
      <p className="text-[11px] leading-4 text-muted">Licensed {stats.licensed} and unlicensed {stats.unlicensed} add up to the total. Inactive overlaps those cards. {stats.service} service accounts are included unless you hide them. {stats.deleted} deleted accounts are only in the Deleted category.</p>
      <div className="og-dir">
        <DataTable
          rows={rows}
          resetKey={`${category}-${query}-${hideService}-${app.tenantId}`}
          noun={noun}
          rowKey={(user) => user.id}
          selectable
          selected={selected}
          onSelectedChange={setSelected}
          tools
          onRow={openUser}
          rowMenu={(user) => [
            { id: "open", label: "Open", onSelect: () => openUser(user) },
            { id: "page", label: "Open full page", onSelect: () => navigate(`/access/users/${user.id}`) },
            { id: "lens", label: "Open in Lens", onSelect: () => navigate(`/access/lens?user=${user.id}`) },
            { id: "trail", label: "View access Trail", onSelect: () => navigate(`/access/trail?actor=${user.id}`) },
          ]}
          toolbar={
            <>
              <SavedViews scope="users" current={{ category, query }} onApply={(next) => { setCategory(next.category); setQuery(next.query); }} />
              <select className="og-input h-8 max-w-[180px]" value={category} onChange={(event) => setCategory(event.target.value)} aria-label="User category">
                {CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
              <label className="og-dir-search">
                <MagnifyingGlassIcon aria-hidden />
                <input className="og-input" placeholder="Search by name, email or department" value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
              <span className="og-total" data-testid="table-total">{rows.length} {noun} · {categoryLabel}</span>
              <button type="button" className="og-icon-tool" aria-label="Copy" title={picked.length ? "Copy selected rows" : "Copy filtered rows"} onClick={() => { const list = picked.length ? picked : rows; void navigator.clipboard?.writeText(list.map((user) => `${user.displayName}\t${user.email}`).join("\n")); app.notify(picked.length ? `Copied ${picked.length} selected` : `Copied ${list.length} filtered`); }}>
                <ClipboardDocumentIcon width={16} height={16} />
              </button>
              <Button className="h-8" onClick={() => { downloadCsv("users.csv", exportRows(picked.length ? picked : rows)); app.notify("CSV downloaded."); }}>CSV</Button>
              <Button className="h-8" onClick={() => { downloadCsv("users-excel.csv", exportRows(picked.length ? picked : rows)); app.notify("Excel-compatible CSV downloaded."); }}>Excel</Button>
              <Button className="h-8" onClick={() => { downloadHtmlReport("users.html", "Users", exportRows(picked.length ? picked : rows).map((row) => row.map(String))); app.notify("Print report downloaded. Open it and print to PDF."); }}>PDF</Button>
              <Button className="h-8" variant="primary" onClick={() => setScheduleOpen(true)}>Schedule</Button>
            </>
          }
          columns={[
            { id: "name", header: "Display name", sort: (user) => user.displayName, filterText: (user) => user.displayName, cell: (user) => (
              <div className="og-name">
                <span className="og-avatar-sm" aria-hidden>{initials(user.displayName)}</span>
                <button type="button" className="og-name-link" title={`Open ${user.displayName}`} onClick={() => openUser(user)}>{user.displayName}</button>
                <TypeBadges user={user} compact />
              </div>
            ) },
            { id: "user", header: "Username", sort: (user) => user.email, filterText: (user) => user.email, className: "og-sub", cell: (user) => <span title={user.email}>{user.email}</span> },
            { id: "dept", header: "Department", sort: (user) => user.department, filterText: (user) => user.department, cell: (user) => user.department || <span className="text-muted">—</span> },
            { id: "signin", header: "Sign-in", sort: (user) => user.signIn, filterText: (user) => user.signIn, cell: (user) => <Badge tone={user.signIn === "allowed" ? "good" : "bad"}>{user.signIn === "allowed" ? "Allowed" : "Blocked"}</Badge> },
            { id: "external", header: "External", sort: (user) => user.kind === "guest" ? 1 : 0, filterText: (user) => user.kind === "guest" ? "yes" : "no", cell: (user) => user.kind === "guest" ? <CheckIcon className="text-[var(--good)]" width={16} height={16} aria-label="External" /> : <span className="text-muted">—</span> },
            { id: "last", header: "Last sign-in", sort: (user) => user.lastSignIn ?? "", filterText: (user) => formatWhen(user.lastSignIn), cell: (user) => formatWhen(user.lastSignIn) },
          ]}
        />
        <aside className="og-side" aria-label="Manage users">
          <h2>Manage</h2>
          <div className="og-side-actions">
            {one && <Button onClick={() => setDrawerId(one.id)}>Open {one.displayName}</Button>}
            {picked.length === 1 && <Button onClick={() => navigate(`/access/users/${picked[0].id}`)}>Open full page</Button>}
            {picked.length === 1 && <Button onClick={() => navigate(`/access/lens?user=${picked[0].id}`)}>Open in Lens</Button>}
            {picked.length === 1 && <Button onClick={() => navigate(`/access/trail?actor=${picked[0].id}`)}>View access Trail</Button>}
            {picked.length === 1 && <Button onClick={() => navigate(`/access/sweep?q=${encodeURIComponent(picked[0].displayName)}`)}>Review in Sweep</Button>}
            {picked.length === 1 && <Button variant="danger" disabled={!app.can("danger") || picked[0].deleted} title={blockedReason(app.can("danger"))} onClick={() => setConfirm("block")}>{picked[0].signIn === "blocked" ? "Allow sign-in" : "Block sign-in"}</Button>}
            <Button onClick={() => navigate("/govern/alerts")}>Configure alerts</Button>
            <label className="mt-1 flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={hideService} onChange={(event) => setHideService(event.target.checked)} /> Hide service accounts</label>
          </div>
          <p className="mt-2 text-[11px] leading-4 text-muted">{picked.length === 0 ? "Select one or more users for directory actions." : picked.length === 1 ? `Actions apply to ${picked[0].displayName}.` : `Actions apply to ${picked.length} selected users. Lens, Trail, and Sweep need a single user.`}</p>
        </aside>
      </div>
      <DetailDrawer open={Boolean(drawer)} title={drawer?.displayName ?? ""} subtitle={drawer?.email} onClose={() => setDrawerId(null)} footer={drawer && <Button variant="primary" onClick={() => navigate(`/access/users/${drawer.id}`)}>Open full page</Button>}>
        {drawer && (
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <Fact label="Department" value={drawer.department || "—"} />
            <Fact label="Title" value={drawer.title || "—"} />
            <Fact label="Sign-in" value={drawer.signIn === "allowed" ? "Allowed" : "Blocked"} />
            <Fact label="License" value={drawer.license} />
            <Fact label="Last sign-in" value={formatWhen(drawer.lastSignIn)} />
            <Fact label="Type" value={drawer.kind} />
          </dl>
        )}
      </DetailDrawer>
      <ConfirmDialog
        open={confirm === "block" && Boolean(one)}
        title={one?.signIn === "blocked" ? "Allow sign-in" : "Block sign-in"}
        body={one ? `${one.displayName} sign-in changes in this demo only.` : ""}
        confirmLabel={one?.signIn === "blocked" ? "Allow sign-in" : "Block sign-in"}
        requireText="BLOCK"
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          if (!one) return;
          const id = one.id;
          const blocked = one.signIn === "blocked";
          app.blockUser(id);
          app.notify({ message: blocked ? "Sign-in allowed." : "Sign-in blocked.", variant: blocked ? "success" : "warning", actionLabel: "Undo", onAction: () => app.blockUser(id) });
        }}
      />
      <Dialog open={scheduleOpen} title="Schedule this user list" onClose={() => setScheduleOpen(false)}>
        <p className="text-sm text-muted">The current filter is saved with the schedule. Delivery uses the notification channels in Settings.</p>
        <form className="mt-3 space-y-3" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); app.addSchedule({ id: `sch-${Date.now()}`, name: "User directory", cadence: data.get("cadence") as "Weekly", target: String(data.get("target")) }); app.notify("Schedule saved for this tenant."); setScheduleOpen(false); }}>
          <label className="block text-sm">Send to<input className="og-input mt-1 w-full" name="target" defaultValue={app.actor.email} /></label>
          <label className="block text-sm">Cadence
            <select className="og-input mt-1 w-full" name="cadence"><option>Weekly</option><option>Daily</option><option>Monthly</option></select>
          </label>
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setScheduleOpen(false)}>Cancel</Button><Button type="submit" variant="primary">Save schedule</Button></div>
        </form>
      </Dialog>
    </div>
  );
}

export function UserDetailPage() {
  const { id } = useParams();
  const app = useApp();
  const navigate = useNavigate();
  const user = app.users.find((item) => item.id === id);
  const [confirm, setConfirm] = useState<"block" | "delete" | null>(null);
  const loading = useViewLoad(id ?? "missing");
  if (loading) return <PageSkeleton />;
  if (!user) return <EmptyState title="This person is not in the tenant" body={`${app.tenant.name} does not have this account. It may belong to the other tenant.`} action={<Link className="text-sm font-medium text-brand" to="/access/users">Back to users</Link>} />;
  const manager = app.users.find((item) => item.id === user.managerId);
  const memberships = app.groups.filter((group) => group.memberIds.includes(user.id));
  const allowed = app.can("danger");
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AccessCTRL / Users"
        title={user.displayName}
        description={`${user.title} · ${user.department}. Guest sign-in names are the home email, not a raw directory alias.`}
        crumbs={[{ label: "Access", to: "/access" }, { label: "Users", to: "/access/users" }, { label: user.displayName }]}
        actions={<Button onClick={() => navigate(`/reports?report=user-activity&user=${user.id}`)}>User activity report</Button>}
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <section className="og-card p-4">
            <div className="flex items-center gap-3">
              <Avatar name={user.displayName} size={48} />
              <div>
                <div className="text-lg font-semibold">{user.displayName}</div>
                <div className="text-sm text-muted">{user.email}</div>
                <div className="mt-1 flex gap-1"><TypeBadges user={user} /><Badge tone={user.signIn === "allowed" ? "good" : "bad"}>{user.signIn === "allowed" ? "Sign-in allowed" : "Sign-in blocked"}</Badge>{user.deleted && <Badge tone="bad">Deleted</Badge>}</div>
              </div>
            </div>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
              <Fact label="Created" value={formatWhen(user.created, false)} />
              <Fact label="Last sign-in" value={formatWhen(user.lastSignIn)} />
              <Fact label="License" value={user.license} />
              <Fact label="Manager" value={manager ? manager.displayName : "No manager"} />
              <Fact label="Directory roles" value={user.entraRoles.length ? user.entraRoles.join(", ") : "None"} />
              <Fact label="Account" value={user.kind === "guest" ? "Guest" : user.kind === "service" ? "Service" : "Member"} />
            </dl>
          </section>
          <div className="grid gap-4 md:grid-cols-2">
            <section className="og-card p-4">
              <h2 className="text-sm font-semibold">OneDrive</h2>
              {user.onedriveGb == null ? <p className="mt-2 text-sm text-muted">No OneDrive. Guests and service accounts do not get one.</p> : <p className="mt-2 text-sm">{formatGb(user.onedriveGb)} used. The site is named OneDrive — {user.displayName} in Storage.</p>}
            </section>
            <section className="og-card p-4">
              <h2 className="text-sm font-semibold">Activity, last 30 days</h2>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                <Stat n={user.analytics.viewed} label="Viewed" />
                <Stat n={user.analytics.created} label="Created" />
                <Stat n={user.analytics.edited} label="Edited" />
                <Stat n={user.analytics.shared} label="Shared" />
              </div>
            </section>
          </div>
          <section className="og-card p-4">
            <h2 className="text-sm font-semibold">Groups · {memberships.length}</h2>
            <ul className="mt-2 divide-y divide-line">
              {memberships.slice(0, 8).map((group) => (
                <li key={group.id} className="flex items-center justify-between py-2 text-sm">
                  <Link className="font-medium text-brand" to={`/access/groups/${group.id}`}>{group.name}</Link>
                  <span className="text-xs text-muted">{group.ownerIds.includes(user.id) ? "Owner" : "Member"}</span>
                </li>
              ))}
              {memberships.length === 0 && <li className="py-2 text-sm text-muted">No group memberships.</li>}
            </ul>
          </section>
          <section className="og-card p-4">
            <h2 className="text-sm font-semibold">Access snapshot</h2>
            <p className="mt-1 text-xs text-muted">Sites reached {user.lens.length}. Unique permissions {user.lens.reduce((sum, grant) => sum + grant.unique.length, 0)}. Lens separates activity from the permission crawl.</p>
            <Link className="mt-2 inline-block text-sm font-medium text-brand" to={`/access/lens?user=${user.id}`}>Open in Lens</Link>
          </section>
        </div>
        <div className="space-y-4">
          <section className="og-card p-4">
            <h2 className="text-sm font-semibold">Investigate</h2>
            <div className="mt-3 flex flex-col gap-2">
              <Button onClick={() => navigate(`/access/mirror?source=${user.id}`)}>Copy permissions</Button>
              <Button onClick={() => navigate("/govern/alerts")}>Configure alerts</Button>
              <Button onClick={() => navigate(`/access/lens?user=${user.id}`)}>Open in Lens</Button>
              <Button onClick={() => navigate(`/access/trail?actor=${user.id}`)}>View access Trail</Button>
              <Button onClick={() => navigate(`/access/sweep?q=${encodeURIComponent(user.displayName)}`)}>Review in Sweep</Button>
            </div>
          </section>
          <DangerZone>
            <Button variant="danger" disabled={!allowed || user.deleted} title={blockedReason(allowed)} onClick={() => setConfirm("block")}>{user.signIn === "blocked" ? "Allow sign-in" : "Block sign-in"}</Button>
            <Button variant="danger" disabled={!allowed || user.deleted} title={blockedReason(allowed)} onClick={() => setConfirm("delete")}>Delete user</Button>
            {user.deleted && <Button variant="danger" disabled={!allowed} title={blockedReason(allowed)} onClick={() => { app.restoreUser(user.id); app.notify(`${user.displayName} restored.`); }}>Restore user</Button>}
          </DangerZone>
        </div>
      </div>
      <ConfirmDialog
        open={confirm === "block"}
        title={user.signIn === "blocked" ? "Allow sign-in" : "Block sign-in"}
        body={user.signIn === "blocked" ? `${user.displayName} will be able to sign in again. Their access does not change.` : `${user.displayName} will not be able to sign in. Their access stays until you remove it in Sweep.`}
        confirmLabel={user.signIn === "blocked" ? "Allow sign-in" : "Block sign-in"}
        requireText="BLOCK"
        onClose={() => setConfirm(null)}
        onConfirm={() => { app.blockUser(user.id); app.notify(user.signIn === "blocked" ? "Sign-in allowed." : "Sign-in blocked. Sweep will list the remaining access."); }}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        title="Delete user"
        body={`${user.displayName} is soft-deleted in this demo. They leave the All list and appear under Deleted, with residual access still visible in Sweep.`}
        confirmLabel="Delete user"
        requireText={user.displayName}
        onClose={() => setConfirm(null)}
        onConfirm={() => { app.deleteUser(user.id); app.notify(`${user.displayName} deleted.`); }}
      />
    </div>
  );
}

function SummaryChip({ label, value, active, onClick, testId }: { label: string; value: number; active: boolean; onClick: () => void; testId?: string }) {
  return (
    <button type="button" className="og-kpi-chip" data-active={active ? "true" : "false"} data-testid={testId} onClick={onClick}>
      <span>{label}</span>
      <strong className="tabular" data-testid={testId ? `${testId}-value` : undefined}>{value}</strong>
    </button>
  );
}

function TypeBadges({ user, compact }: { user: User; compact?: boolean }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {user.kind === "guest" && <Badge tone="info">Guest</Badge>}
      {user.kind === "service" && <Badge>Service</Badge>}
      {user.admin && <Badge tone="brand">Admin</Badge>}
      {user.kind === "member" && !user.admin && !compact && <Badge>Member</Badge>}
    </span>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-xs text-muted">{label}</dt><dd className="font-medium">{value}</dd></div>;
}

function Stat({ n, label }: { n: number; label: string }) {
  return <div><div className="text-xl font-semibold tabular">{n}</div><div className="text-[11px] text-muted">{label}</div></div>;
}
