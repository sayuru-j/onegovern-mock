import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { siteKindLabel } from "@/data/metrics";
import type { SharingMode, SiteKind } from "@/data/types";
import { SHARING_LABEL, formatStorage, formatWhen, siteHref } from "@/lib/format";
import { blockedReason } from "@/components/shell";
import { Badge, Button, ConfirmDialog, DangerZone, DataTable, Dialog, EmptyState, Kpi, PageHeader, PageSkeleton, useViewLoad } from "@/components/kit";

export function SitesPage() {
  const app = useApp();
  const navigate = useNavigate();
  const [kind, setKind] = useState<"all" | SiteKind>("all");
  const [query, setQuery] = useState("");
  const loading = useViewLoad(app.tenantId);
  const counts = {
    team: app.sites.filter((site) => site.kind === "team").length,
    m365: app.sites.filter((site) => site.kind === "m365").length,
    sharepoint: app.sites.filter((site) => site.kind === "sharepoint").length,
    onedrive: app.sites.filter((site) => site.kind === "onedrive").length,
  };
  const rows = useMemo(
    () => app.sites.filter((site) => (kind === "all" || site.kind === kind) && `${site.name} ${site.path}`.toLowerCase().includes(query.trim().toLowerCase())),
    [app.sites, kind, query],
  );
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AccessCTRL"
        title="Sites"
        description="Teams, Microsoft 365 groups, SharePoint sites and OneDrive. OneDrive rows are named after the owner. The last-modified time here is the same field the site page uses."
        crumbs={[{ label: "Access", to: "/access" }, { label: "Sites" }]}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Teams" value={String(counts.team)} hint="Microsoft Teams" />
        <Kpi label="Microsoft 365 groups" value={String(counts.m365)} hint="Group-connected sites" />
        <Kpi label="SharePoint" value={String(counts.sharepoint)} hint="Communication and system sites" />
        <Kpi label="OneDrive" value={String(counts.onedrive)} hint="Named by the person" />
      </div>
      <p className="text-xs text-muted">These add up to {app.sites.length}, which is also the indexed-site count on Storage.</p>
      <div className="flex flex-wrap gap-2">
        <select className="og-input" aria-label="Site type" value={kind} onChange={(event) => setKind(event.target.value as "all" | SiteKind)}>
          <option value="all">All sites</option>
          <option value="team">Teams</option>
          <option value="m365">Microsoft 365</option>
          <option value="sharepoint">SharePoint</option>
          <option value="onedrive">OneDrive</option>
        </select>
        <input className="og-input min-w-[220px] flex-1" placeholder="Search by name or path" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <DataTable
        rows={rows}
        resetKey={`${kind}-${query}-${app.tenantId}`}
        noun="sites"
        rowKey={(site) => site.id}
        onRow={(site) => navigate(`/access/sites/${site.id}`)}
        columns={[
          { id: "name", header: "Name", sort: (site) => site.name, cell: (site) => <div><div className="font-medium">{site.name}</div><div className="text-xs text-muted" title={siteHref(app.tenant.sharePointHost, site.path, site.kind)}>{site.path}</div></div> },
          { id: "kind", header: "Type", sort: (site) => site.kind, cell: (site) => siteKindLabel(site.kind) },
          { id: "admin", header: "Primary admin", sort: (site) => adminName(site.primaryAdminId, app.users), cell: (site) => site.primaryAdminId ? adminName(site.primaryAdminId, app.users) : <Badge tone="bad">No owner</Badge> },
          { id: "modified", header: "Last modified", sort: (site) => site.lastModified, cell: (site) => formatWhen(site.lastModified) },
          { id: "storage", header: "Storage", sort: (site) => site.storageGb, cell: (site) => formatStorage(site.storageGb) },
          { id: "sharing", header: "Sharing", sort: (site) => site.sharing, className: "min-w-[220px] whitespace-normal", cell: (site) => SHARING_LABEL[site.sharing] },
        ]}
      />
    </div>
  );
}

function adminName(id: string | null, users: { id: string; displayName: string }[]) {
  if (!id) return "No owner";
  return users.find((user) => user.id === id)?.displayName ?? "No owner";
}

export function SiteDetailPage() {
  const { id } = useParams();
  const app = useApp();
  const navigate = useNavigate();
  const site = app.sites.find((item) => item.id === id);
  const [shareOpen, setShareOpen] = useState(false);
  const [grantOpen, setGrantOpen] = useState(false);
  const [sharing, setSharing] = useState<SharingMode>("org");
  const [person, setPerson] = useState("");
  const loading = useViewLoad(id ?? "missing");
  if (loading) return <PageSkeleton />;
  if (!site) return <EmptyState title="This site is not in the tenant" body="The directory and this page use the same site list." action={<Link className="text-sm font-medium text-brand" to="/access/sites">Back to sites</Link>} />;
  const admin = app.users.find((user) => user.id === site.primaryAdminId);
  const allowed = app.can("danger");
  const href = siteHref(app.tenant.sharePointHost, site.path, site.kind);
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AccessCTRL / Sites"
        title={site.name}
        description={`${site.template} · ${SHARING_LABEL[site.sharing]}. Last modified ${formatWhen(site.lastModified)}, the same time as the sites list.`}
        crumbs={[{ label: "Access", to: "/access" }, { label: "Sites", to: "/access/sites" }, { label: site.name }]}
        meta={href}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="People reached" value={String(site.counts.users)} hint="Includes people who arrive through a group" />
        <Kpi label="Anonymous links" value={String(site.counts.anonymousLinks)} hint="Anyone links on this site" />
        <Kpi label="External people" value={String(site.counts.externalUsers)} hint="Guests with access" />
        <Kpi label="Unique permissions" value={String(site.counts.uniquePermissions)} hint="Broken inheritance" />
        <Kpi label="Company-wide links" value={String(site.counts.companyLinks)} hint="Everyone in the organization" />
        <Kpi label="Shared with everyone" value={String(site.counts.everyoneShares)} hint="Also listed on Exposure when current" />
        <Kpi label="Shared externally" value={String(site.counts.externalShares)} hint="Guest or external links" />
        <Kpi label="Storage" value={formatStorage(site.storageGb)} hint={`Inactive ${formatStorage(site.inactiveGb)}`} />
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <section className="og-card p-4">
            <h2 className="text-sm font-semibold">Permissions</h2>
            <p className="mt-1 text-xs text-muted">The table lists grants. “People reached” is higher when a group expands to many people. A site with an admin always has at least the admin grant.</p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-muted"><tr><th className="py-1">Principal</th><th>Type</th><th>Permission</th><th>How</th></tr></thead>
                <tbody>
                  {site.permissions.map((permission) => (
                    <tr key={permission.id} className="border-t border-line"><td className="py-2 font-medium">{permission.name}</td><td>{permission.principalType}</td><td>{permission.role}</td><td className="text-muted">{permission.via}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="og-card p-4">
            <h2 className="text-sm font-semibold">Usage, last 30 days</h2>
            <p className="mt-2 text-sm">{site.activity30d.views} views · {site.activity30d.edits} edits · {site.activity30d.shares} shares. These figures come from the audit feed, the same one Activity Explorer uses.</p>
          </section>
        </div>
        <div className="space-y-4">
          <section className="og-card p-4">
            <h2 className="text-sm font-semibold">Lifecycle</h2>
            <dl className="mt-2 space-y-2 text-sm">
              <div><dt className="text-xs text-muted">Owner</dt><dd>{admin ? admin.displayName : "No owner"}</dd></div>
              <div><dt className="text-xs text-muted">Policy</dt><dd>{site.lifecycle.policy ?? "No retention policy"}</dd></div>
              <div><dt className="text-xs text-muted">Kept until</dt><dd>{site.lifecycle.keptUntil ? formatWhen(site.lifecycle.keptUntil, false) : "No end date"}</dd></div>
              <div><dt className="text-xs text-muted">Workspace review</dt><dd>{site.lifecycle.workspaceReview}</dd></div>
              <div><dt className="text-xs text-muted">Next review</dt><dd>{site.lifecycle.reviewDue ? formatWhen(site.lifecycle.reviewDue, false) : "Not scheduled"}</dd></div>
            </dl>
          </section>
          <section className="og-card p-4">
            <h2 className="text-sm font-semibold">Manage</h2>
            <div className="mt-3 flex flex-col gap-2">
              <Button disabled={!allowed} title={blockedReason(allowed)} onClick={() => setGrantOpen(true)}>Grant access</Button>
              <Button onClick={() => navigate(`/access/trail?site=${site.id}`)}>View Trail</Button>
              <Button onClick={() => navigate("/access/exposure")}>Open Exposure</Button>
              <Button onClick={() => navigate("/access/sweep")}>Review in Sweep</Button>
              <Button onClick={() => navigate("/data/policies")}>Manage policies</Button>
            </div>
          </section>
          <DangerZone>
            <Button variant="danger" disabled={!allowed} title={blockedReason(allowed)} onClick={() => { setSharing(site.sharing); setShareOpen(true); }}>Change sharing settings</Button>
            {!site.lifecycle.ownerId && <Button variant="danger" disabled={!allowed} title={blockedReason(allowed)} onClick={() => { app.assignOwner(site.id, app.actor.id); app.notify(`${app.actor.displayName} is now the owner.`); }}>Assign yourself as owner</Button>}
          </DangerZone>
        </div>
      </div>
      <Dialog open={grantOpen} title="Grant access" onClose={() => setGrantOpen(false)}>
        <select className="og-input w-full" value={person} onChange={(event) => setPerson(event.target.value)}>
          <option value="">Choose a person</option>
          {app.users.filter((user) => !user.deleted).slice(0, 40).map((user) => <option key={user.id} value={user.id}>{user.displayName}</option>)}
        </select>
        <div className="mt-3 flex justify-end"><Button variant="primary" disabled={!person} onClick={() => { app.grantSiteAccess(site.id, person); app.notify("Direct edit access added."); setGrantOpen(false); }}>Grant edit</Button></div>
      </Dialog>
      <ConfirmDialog
        open={shareOpen}
        title="Change sharing settings"
        body={`Set ${site.name} to “${SHARING_LABEL[sharing]}”. This does not delete links that already exist. Remove those from Exposure.`}
        confirmLabel="Change sharing"
        requireText="SHARE"
        onClose={() => setShareOpen(false)}
        onConfirm={() => { app.setSiteSharing(site.id, sharing); app.notify("Sharing setting updated."); }}
      />
      {shareOpen && (
        <div className="fixed bottom-20 right-4 z-[60] w-64 rounded-xl border border-line bg-elev p-3 shadow-card">
          <label className="text-xs text-muted">New sharing setting
            <select className="og-input mt-1 w-full" value={sharing} onChange={(event) => setSharing(event.target.value as SharingMode)}>
              {(Object.keys(SHARING_LABEL) as SharingMode[]).map((mode) => <option key={mode} value={mode}>{SHARING_LABEL[mode]}</option>)}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}
