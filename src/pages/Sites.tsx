import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BuildingOffice2Icon, ClipboardDocumentIcon, MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { useApp } from "@/context/AppContext";
import { siteKindLabel } from "@/data/metrics";
import type { SharingMode, Site, SiteKind } from "@/data/types";
import { SHARING_LABEL, downloadCsv, formatStorage, formatWhen, siteHref } from "@/lib/format";
import { blockedReason } from "@/components/shell";
import { Badge, Button, ConfirmDialog, DangerZone, DataTable, DetailDrawer, Dialog, EmptyState, Kpi, PageHeader, PageSkeleton, SavedViews, useViewLoad } from "@/components/kit";

export function SitesPage() {
  const app = useApp();
  const navigate = useNavigate();
  const [kind, setKind] = useState<"all" | SiteKind>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [drawerId, setDrawerId] = useState<string | null>(null);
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
  const picked = rows.filter((site) => selected.has(site.id));
  const drawer = app.sites.find((site) => site.id === drawerId) ?? null;
  const openSite = (site: Site) => { setDrawerId(site.id); setSelected(new Set([site.id])); };
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-3">
      <PageHeader compact eyebrow="AccessCTRL / Sites" title="Sites" description="Teams, Microsoft 365 groups, SharePoint sites and OneDrive. OneDrive rows are named after the owner. The last-modified time here is the same field the site page uses." crumbs={[{ label: "Access", to: "/access" }, { label: "Sites" }]} />
      <div className="og-kpi-strip" aria-label="Site summary">
        <SummaryChip active={kind === "all"} label="All" value={app.sites.length} onClick={() => setKind("all")} />
        <SummaryChip active={kind === "team"} label="Teams" value={counts.team} onClick={() => setKind("team")} />
        <SummaryChip active={kind === "m365"} label="Microsoft 365" value={counts.m365} onClick={() => setKind("m365")} />
        <SummaryChip active={kind === "sharepoint"} label="SharePoint" value={counts.sharepoint} onClick={() => setKind("sharepoint")} />
        <SummaryChip active={kind === "onedrive"} label="OneDrive" value={counts.onedrive} onClick={() => setKind("onedrive")} />
      </div>
      <p className="text-[11px] leading-4 text-muted">These add up to {app.sites.length}, which is also the indexed-site count on Storage.</p>
      <div className="og-dir">
        <DataTable
          rows={rows}
          resetKey={`${kind}-${query}-${app.tenantId}`}
          noun="sites"
          rowKey={(site) => site.id}
          selectable
          selected={selected}
          onSelectedChange={setSelected}
          tools
          onRow={openSite}
          rowMenu={(site) => [
            { id: "open", label: "Open", onSelect: () => openSite(site) },
            { id: "page", label: "Open full page", onSelect: () => navigate(`/access/sites/${site.id}`) },
            { id: "trail", label: "Open Trail", onSelect: () => navigate("/access/trail") },
          ]}
          toolbar={
            <>
              <SavedViews scope="sites" current={{ category: kind, query }} onApply={(next) => { setKind(next.category as "all" | SiteKind); setQuery(next.query); }} />
              <select className="og-input h-8 max-w-[180px]" aria-label="Site type" value={kind} onChange={(event) => setKind(event.target.value as "all" | SiteKind)}>
                <option value="all">All sites</option>
                <option value="team">Teams</option>
                <option value="m365">Microsoft 365</option>
                <option value="sharepoint">SharePoint</option>
                <option value="onedrive">OneDrive</option>
              </select>
              <label className="og-dir-search">
                <MagnifyingGlassIcon aria-hidden />
                <input className="og-input" placeholder="Search by name or path" value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
              <span className="og-total" data-testid="table-total">{rows.length} sites</span>
              <Button className="h-8" onClick={() => { const list = picked.length ? picked : rows; downloadCsv("sites.csv", [["Name", "Path", "Storage", "Sharing"], ...list.map((site) => [site.name, site.path, formatStorage(site.storageGb), SHARING_LABEL[site.sharing]])]); app.notify({ message: "CSV downloaded.", variant: "success", actionLabel: "View", onAction: () => navigate("/data/storage") }); }}>CSV</Button>
              <button type="button" className="og-icon-tool" aria-label="Copy" title={picked.length ? "Copy selected rows" : "Copy filtered rows"} onClick={() => { const list = picked.length ? picked : rows; void navigator.clipboard?.writeText(list.map((site) => site.name).join("\n")); app.notify(`Copied ${list.length} ${picked.length ? "selected" : "filtered"}`); }}>
                <ClipboardDocumentIcon width={16} height={16} />
              </button>
            </>
          }
          columns={[
            { id: "name", header: "Name", sort: (site) => site.name, filterText: (site) => site.name, cell: (site) => (
              <div className="og-name">
                <span className="og-avatar-sm" aria-hidden><BuildingOffice2Icon width={12} height={12} /></span>
                <button type="button" className="og-name-link" onClick={() => openSite(site)}>{site.name}</button>
              </div>
            ) },
            { id: "url", header: "URL", sort: (site) => site.path, filterText: (site) => site.path, className: "og-sub", cell: (site) => <span title={siteHref(app.tenant.sharePointHost, site.path, site.kind)}>{site.path}</span> },
            { id: "admin", header: "Primary admin", sort: (site) => adminName(site.primaryAdminId, app.users), filterText: (site) => adminName(site.primaryAdminId, app.users), cell: (site) => site.primaryAdminId ? <button type="button" className="og-name-link" onClick={() => navigate(`/access/users/${site.primaryAdminId}`)}>{adminName(site.primaryAdminId, app.users)}</button> : <Badge tone="bad">No owner</Badge> },
            { id: "modified", header: "Last modified", sort: (site) => site.lastModified, filterText: (site) => formatWhen(site.lastModified), cell: (site) => formatWhen(site.lastModified) },
            { id: "storage", header: "Storage", sort: (site) => site.storageGb, filterText: (site) => formatStorage(site.storageGb), cell: (site) => <span className="tabular">{formatStorage(site.storageGb)}</span> },
            { id: "sharing", header: "Sharing", sort: (site) => site.sharing, filterText: (site) => SHARING_LABEL[site.sharing], className: "og-sub", cell: (site) => <span title={SHARING_LABEL[site.sharing]}>{SHARING_LABEL[site.sharing]}</span> },
          ]}
        />
        <aside className="og-side" aria-label="Manage sites">
          <h2>Manage</h2>
          <div className="og-side-actions">
            {picked.length === 1 && <Button onClick={() => setDrawerId(picked[0].id)}>Open {picked[0].name}</Button>}
            {picked.length === 1 && <Button onClick={() => navigate(`/access/sites/${picked[0].id}`)}>Open full page</Button>}
            {picked.length === 1 && <Button onClick={() => navigate("/access/trail")}>Open Trail</Button>}
            {picked.length === 1 && <Button onClick={() => navigate("/access/exposure")}>Open Exposure</Button>}
            {picked.length === 1 && <Button onClick={() => navigate("/data/storage")}>Storage insights</Button>}
          </div>
          <p className="mt-2 text-[11px] leading-4 text-muted">{picked.length === 0 ? "Select one or more sites for directory actions." : picked.length === 1 ? `Actions apply to ${picked[0].name}.` : `${picked.length} sites selected. Trail and Exposure need a single site.`}</p>
        </aside>
      </div>
      <DetailDrawer open={Boolean(drawer)} title={drawer?.name ?? ""} subtitle={drawer ? siteHref(app.tenant.sharePointHost, drawer.path, drawer.kind) : undefined} onClose={() => setDrawerId(null)} footer={drawer && <Button variant="primary" onClick={() => navigate(`/access/sites/${drawer.id}`)}>Open full page</Button>}>
        {drawer && (
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs text-muted">Type</dt><dd>{siteKindLabel(drawer.kind)}</dd></div>
            <div><dt className="text-xs text-muted">Primary admin</dt><dd>{adminName(drawer.primaryAdminId, app.users)}</dd></div>
            <div><dt className="text-xs text-muted">Last modified</dt><dd>{formatWhen(drawer.lastModified)}</dd></div>
            <div><dt className="text-xs text-muted">Storage</dt><dd>{formatStorage(drawer.storageGb)}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-muted">Sharing</dt><dd>{SHARING_LABEL[drawer.sharing]}</dd></div>
          </dl>
        )}
      </DetailDrawer>
    </div>
  );
}

function SummaryChip({ label, value, active, onClick }: { label: string; value: number; active: boolean; onClick: () => void }) {
  return (
    <button type="button" className="og-kpi-chip" data-active={active ? "true" : "false"} onClick={onClick}>
      <span>{label}</span>
      <strong className="tabular">{value}</strong>
    </button>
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
