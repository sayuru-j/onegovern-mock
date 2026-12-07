import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { daysBetween, personInactive, userStats } from "@/data/metrics";
import type { User } from "@/data/types";
import { downloadCsv, downloadHtmlReport, formatGb, formatWhen } from "@/lib/format";
import { blockedReason } from "@/components/shell";
import { Avatar, Badge, Button, ConfirmDialog, DangerZone, DataTable, Dialog, EmptyState, Kpi, PageHeader, PageSkeleton, useViewLoad } from "@/components/kit";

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
  const exportRows = () => [
    ["Name", "Email", "Department", "Title", "Sign-in", "Type", "License", "Last sign-in"],
    ...rows.map((user) => [user.displayName, user.email, user.department, user.title, user.signIn, user.kind, user.license, formatWhen(user.lastSignIn)]),
  ];
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AccessCTRL"
        title="Users"
        description="Everyone in the tenant. Guests are shown by name and home email. Service accounts are badged and can be hidden. The count is the filtered total, not the page size."
        crumbs={[{ label: "Access", to: "/access" }, { label: "Users" }]}
        actions={
          <>
            <Button onClick={() => { downloadCsv("users.csv", exportRows()); app.notify("CSV downloaded."); }}>CSV</Button>
            <Button onClick={() => { downloadCsv("users-excel.csv", exportRows()); app.notify("Excel-compatible CSV downloaded."); }}>Excel</Button>
            <Button onClick={() => { downloadHtmlReport("users.html", "Users", exportRows().map((row) => row.map(String))); app.notify("Print report downloaded. Open it and print to PDF."); }}>PDF</Button>
            <Button variant="primary" onClick={() => setScheduleOpen(true)}>Schedule</Button>
          </>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi testId="metric-users" label="Total users" value={String(stats.total)} hint={`Licensed ${stats.licensed} + unlicensed ${stats.unlicensed}`} to="/access/users" linkLabel="Showing all accounts" />
        <Kpi label="External" value={String(stats.external)} hint="Guest accounts, by display name" />
        <Kpi label="Unlicensed" value={String(stats.unlicensed)} hint="Includes guests and service accounts" />
        <Kpi label="Licensed" value={String(stats.licensed)} hint="Microsoft 365 E3 or E5" />
        <Kpi label={`Inactive ≥ ${app.threshold} days`} value={String(stats.inactive)} hint="Same threshold as Settings, Outsider and the score" />
      </div>
      <p className="text-xs text-muted">Licensed and unlicensed add up to the total. Inactive overlaps those cards. Categories can overlap. {stats.service} service accounts are included unless you hide them. {stats.deleted} deleted accounts are only in the Deleted category.</p>
      <div className="flex flex-wrap items-center gap-2">
        <select className="og-input" value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Category">
          {CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <input className="og-input min-w-[220px] flex-1" placeholder="Search by name, email or department" value={query} onChange={(event) => setQuery(event.target.value)} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hideService} onChange={(event) => setHideService(event.target.checked)} /> Hide service accounts</label>
        <Link className="text-sm font-medium text-brand" to="/govern/alerts">Configure alerts</Link>
      </div>
      <DataTable
        rows={rows}
        resetKey={`${category}-${query}-${hideService}-${app.tenantId}`}
        noun={category === "all" && !hideService && !query ? "users" : "matching users"}
        rowKey={(user) => user.id}
        onRow={(user) => navigate(`/access/users/${user.id}`)}
        columns={[
          { id: "name", header: "Person", sort: (user) => user.displayName, cell: (user) => <Person user={user} /> },
          { id: "dept", header: "Department", sort: (user) => user.department, cell: (user) => user.department || "Not set" },
          { id: "signin", header: "Sign-in", sort: (user) => user.signIn, cell: (user) => <Badge tone={user.signIn === "allowed" ? "good" : "bad"}>{user.signIn === "allowed" ? "Allowed" : "Blocked"}</Badge> },
          { id: "type", header: "Type", sort: (user) => user.kind, cell: (user) => <TypeBadges user={user} /> },
          { id: "license", header: "License", sort: (user) => user.license, cell: (user) => user.license },
          { id: "last", header: "Last sign-in", sort: (user) => user.lastSignIn ?? "", cell: (user) => formatWhen(user.lastSignIn) },
        ]}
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

function Person({ user }: { user: User }) {
  return (
    <div className="flex items-center gap-2">
      <Avatar name={user.displayName} />
      <div>
        <div className="font-medium">{user.displayName}</div>
        <div className="text-xs text-muted">{user.email}</div>
      </div>
    </div>
  );
}

function TypeBadges({ user }: { user: User }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {user.kind === "guest" && <Badge tone="info">Guest</Badge>}
      {user.kind === "service" && <Badge>Service</Badge>}
      {user.admin && <Badge tone="brand">Admin</Badge>}
      {user.kind === "member" && !user.admin && <Badge>Member</Badge>}
    </span>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-xs text-muted">{label}</dt><dd className="font-medium">{value}</dd></div>;
}

function Stat({ n, label }: { n: number; label: string }) {
  return <div><div className="text-xl font-semibold tabular">{n}</div><div className="text-[11px] text-muted">{label}</div></div>;
}
