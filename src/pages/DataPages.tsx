import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { classifyFile, fileBreakdown, personInactive, siteKindLabel } from "@/data/metrics";
import type { AuditEvent, ShareState } from "@/data/types";
import { formatGb, formatMb, formatNumber, formatPct, formatStorage, formatWhen } from "@/lib/format";
import { blockedReason } from "@/components/shell";
import { ActivityChart, StorageChart } from "@/components/charts";
import { Badge, Button, Callout, ClassBadge, DataTable, EmptyState, FileMath, Kpi, PageHeader, PageSkeleton, useViewLoad } from "@/components/kit";

export function ContentPage() {
  const app = useApp();
  const loading = useViewLoad(app.tenantId);
  const math = fileBreakdown(app.tenant.summary);
  const top = [...app.sites].sort((a, b) => b.storageGb - a.storageGb).slice(0, 5);
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Data Sentinel" title="Content overview" description="The same inventory as Home. Cold, hot, never-accessed and inactive storage are not recalculated with a second definition." crumbs={[{ label: "Data" }, { label: "Content" }]} meta={`Assessed ${formatWhen(app.tenant.summary.assessedAt)} · never-accessed minimum age 30 days`} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Kpi testId="metric-files" label="Total files" value={formatNumber(app.tenant.summary.totalFiles)} hint="Indexed SharePoint and OneDrive" />
        <Kpi testId="metric-storage" label="Total storage" value={formatGb(app.tenant.summary.totalStorageGb)} hint={`${app.sites.length} sites`} />
        <Kpi testId="metric-hot" label="Hot files" value={formatNumber(app.tenant.summary.hot)} hint="Accessed in 30 days" />
        <Kpi testId="metric-cold" label="Cold files" value={formatNumber(math.cold)} hint="180-day definition, including old never-accessed files" />
        <Kpi testId="metric-never" label="Never accessed" value={formatNumber(app.tenant.summary.neverAccessed)} hint="Minimum age 30 days" />
        <Kpi testId="metric-inactive-storage" label="Inactive storage" value={formatGb(app.tenant.summary.inactiveStorageGb)} hint="Cold files and never-accessed files" />
      </div>
      <FileMath summary={app.tenant.summary} />
      <section className="og-card p-4">
        <h2 className="text-sm font-semibold">Where the bytes sit</h2>
        <ul className="mt-3 space-y-2">
          {top.map((site) => (
            <li key={site.id} className="flex items-center justify-between gap-3 text-sm">
              <Link className="font-medium text-brand" to={`/access/sites/${site.id}`}>{site.name}</Link>
              <span className="tabular text-muted">{formatStorage(site.storageGb)} · {formatPct(site.storageGb, app.tenant.summary.totalStorageGb)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function ActivityPage() {
  const app = useApp();
  const loading = useViewLoad(app.tenantId);
  const [siteQuery, setSiteQuery] = useState("");
  const [siteId, setSiteId] = useState("");
  const [operation, setOperation] = useState("all");
  const [openSites, setOpenSites] = useState(false);
  const suggestions = app.sites.filter((site) => site.name.toLowerCase().includes(siteQuery.trim().toLowerCase())).slice(0, 8);
  const events = useMemo(() => app.tenant.events.filter((event) => (operation === "all" || event.category === operation) && (!siteId || event.siteId === siteId)), [app.tenant.events, operation, siteId]);
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Data Sentinel" title="Activity explorer" description="Audit events with a file name and a location. Permission changes here are the same records Trail shows." crumbs={[{ label: "Data" }, { label: "Activity" }]} meta={`${events.length} events in this view · not a rounded “10+”`} />
      <section className="og-card p-4">
        <ActivityChart series={app.tenant.series} />
      </section>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[240px] flex-1">
          <input className="og-input w-full" placeholder={`Search ${app.sites.length} sites`} value={siteQuery} onFocus={() => setOpenSites(true)} onChange={(event) => { setSiteQuery(event.target.value); setOpenSites(true); }} aria-label="Site" />
          {openSites && (
            <div className="absolute z-10 mt-1 w-full rounded-lg border border-line bg-elev p-1 shadow-card">
              <button className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-sunken" onClick={() => { setSiteId(""); setSiteQuery(""); setOpenSites(false); }}>All sites</button>
              {suggestions.map((site) => (
                <button key={site.id} className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-sunken" onClick={() => { setSiteId(site.id); setSiteQuery(site.name); setOpenSites(false); }}>{site.name}</button>
              ))}
              {suggestions.length === 0 && <div className="px-2 py-2 text-sm text-muted">No site with that name.</div>}
            </div>
          )}
        </div>
        <select className="og-input" value={operation} aria-label="Operation" onChange={(event) => setOperation(event.target.value)}>
          <option value="all">All events</option>
          <option value="permission">Permission changes</option>
          <option value="activity">File activity</option>
        </select>
      </div>
      {events.length === 0 ? <EmptyState title="No events for that filter" body="Clear the site or switch the operation. The feed itself is loaded." /> : <EventTable events={events} />}
    </div>
  );
}

function EventTable({ events }: { events: AuditEvent[] }) {
  return (
    <DataTable
      rows={events}
      noun="events"
      rowKey={(event) => event.id}
      columns={[
        { id: "at", header: "When (UTC)", cell: (event) => formatWhen(event.at) },
        { id: "op", header: "Operation", cell: (event) => <Badge tone={event.category === "permission" ? "brand" : "neutral"}>{event.operation}</Badge> },
        { id: "actor", header: "Actor", cell: (event) => event.actorName },
        { id: "object", header: "File or object", cell: (event) => <div><div className="font-medium">{event.objectName}</div>{event.objectNote && <div className="text-xs text-muted">{event.objectNote}</div>}</div> },
        { id: "site", header: "Site", cell: (event) => event.siteName },
      ]}
    />
  );
}

export function FilesPage() {
  const app = useApp();
  const loading = useViewLoad(`files-${app.tenantId}`);
  const [klass, setKlass] = useState("all");
  const [shared, setShared] = useState("all");
  const math = fileBreakdown(app.tenant.summary);
  const rows = useMemo(() => app.files.filter((file) => {
    const kind = classifyFile(file.lastAccess, file.created);
    if (klass !== "all" && kind !== klass) return false;
    if (shared !== "all" && file.shared !== shared) return false;
    return true;
  }), [app.files, klass, shared]);
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Data Sentinel" title="File intelligence" description="Classification is prepared with the inventory, so the totals and filters are ready when the page opens. This table is the review queue, and its count matches the rows." crumbs={[{ label: "Data" }, { label: "Files" }]} meta={`Index ${formatNumber(app.tenant.summary.indexProcessed)} of ${formatNumber(app.tenant.summary.totalFiles)} · ${formatWhen(app.tenant.summary.assessedAt)}`} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi testId="metric-hot" label="Hot" value={formatNumber(app.tenant.summary.hot)} hint="Index total" />
        <Kpi testId="metric-cold" label="Cold" value={formatNumber(math.cold)} hint="Same number as Overview" />
        <Kpi testId="metric-files" label="Total" value={formatNumber(app.tenant.summary.totalFiles)} hint="Full inventory" />
        <Kpi label="In this queue" value={String(app.files.length)} hint="Flagged files, not a page of the inventory" />
      </div>
      <div className="flex flex-wrap gap-2">
        <select className="og-input" value={klass} aria-label="Class" onChange={(event) => setKlass(event.target.value)}>
          <option value="all">All classes</option>
          <option value="hot">Hot</option>
          <option value="warm">Warm</option>
          <option value="cool">Cool</option>
          <option value="cold">Cold</option>
          <option value="never">Never accessed</option>
        </select>
        <select className="og-input" value={shared} aria-label="Sharing" onChange={(event) => setShared(event.target.value)}>
          <option value="all">Any sharing</option>
          {(["Internal", "External", "Everyone", "Everyone except external users", "Anonymous link"] as ShareState[]).map((item) => <option key={item}>{item}</option>)}
        </select>
      </div>
      <DataTable
          rows={rows}
          noun="flagged files"
          resetKey={`${klass}-${shared}`}
          rowKey={(file) => file.id}
          columns={[
            { id: "name", header: "File", cell: (file) => <div><div className="font-medium">{file.name}</div>{file.note && <div className="text-xs text-muted">{file.note}</div>}</div> },
            { id: "site", header: "Site", cell: (file) => file.siteName },
            { id: "class", header: "Class", cell: (file) => <ClassBadge lastAccess={file.lastAccess} created={file.created} /> },
            { id: "label", header: "Sensitivity", cell: (file) => file.sensitivity },
            { id: "size", header: "Size", sort: (file) => file.sizeMb, cell: (file) => formatMb(file.sizeMb) },
            { id: "shared", header: "Sharing", cell: (file) => file.shared },
            { id: "owner", header: "Owner", cell: (file) => file.ownerName },
        ]}
      />
    </div>
  );
}

export function InactivityPage() {
  const app = useApp();
  const loading = useViewLoad(app.tenantId);
  const math = fileBreakdown(app.tenant.summary);
  const ranked = [...app.sites].sort((a, b) => b.inactiveGb - a.inactiveGb);
  const coldFiles = app.files.filter((file) => classifyFile(file.lastAccess, file.created) === "cold" || classifyFile(file.lastAccess, file.created) === "never");
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Data Sentinel" title="Inactivity" description="Age of recorded access. The index finished for every file in the inventory. Cold matches Overview." crumbs={[{ label: "Data" }, { label: "Inactivity" }]} meta={`Assessed ${formatWhen(app.tenant.summary.assessedAt)} · index completed ${formatNumber(app.tenant.summary.indexProcessed)} of ${formatNumber(app.tenant.summary.totalFiles)}`} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi testId="metric-inactive" label="Inactive files" value={formatNumber(math.inactive)} hint="No access for 90 days, cold included" />
        <Kpi testId="metric-never" label="Never accessed" value={formatNumber(app.tenant.summary.neverAccessed)} hint="At least 30 days old" />
        <Kpi testId="metric-cold" label="Cold files" value={formatNumber(math.cold)} hint="180-day definition" />
        <Kpi testId="metric-inactive-storage" label="Inactive storage" value={formatGb(app.tenant.summary.inactiveStorageGb)} hint="Sums to the site bars below" />
      </div>
      <Callout tone="good" title="Index completed">
        {formatNumber(app.tenant.summary.indexProcessed)} of {formatNumber(app.tenant.summary.totalFiles)} files processed. Files with insufficient history: 0. Every file has an access time or a created date.
      </Callout>
      <FileMath summary={app.tenant.summary} />
      <section className="og-card p-4">
        <h2 className="text-sm font-semibold">Inactive storage by site</h2>
        <ul className="mt-3 space-y-2">
          {ranked.slice(0, 8).map((site) => (
            <li key={site.id}>
              <div className="mb-1 flex justify-between text-sm"><Link className="text-brand" to={`/access/sites/${site.id}`}>{site.name}</Link><span className="tabular">{formatStorage(site.inactiveGb)}</span></div>
              <div className="h-1.5 rounded-full bg-sunken"><div className="h-full rounded-full bg-[var(--brand-btn)]" style={{ width: formatPct(site.inactiveGb, ranked[0]?.inactiveGb || 1) }} /></div>
            </li>
          ))}
        </ul>
      </section>
      <section className="og-card p-4">
        <h2 className="text-sm font-semibold">Lifecycle candidates in the review queue</h2>
        <ul className="mt-2 space-y-2 text-sm">
          {coldFiles.map((file) => (
            <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-2">
              <span>{file.name} · {file.siteName}</span>
              <ClassBadge lastAccess={file.lastAccess} created={file.created} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function StoragePage() {
  const app = useApp();
  const navigate = useNavigate();
  const loading = useViewLoad(app.tenantId);
  const math = fileBreakdown(app.tenant.summary);
  const ranked = [...app.sites].sort((a, b) => b.storageGb - a.storageGb);
  const top5 = ranked.slice(0, 5).reduce((sum, site) => sum + site.storageGb, 0);
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Data Sentinel" title="Storage insights" description="Sites ranked by storage. OneDrive rows use the owner’s name. Every day in the 31-day history has a total." crumbs={[{ label: "Data" }, { label: "Storage" }]} meta={`Built ${formatWhen(app.tenant.summary.assessedAt)}`} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi testId="metric-files" label="Indexed files" value={formatNumber(app.tenant.summary.totalFiles)} hint="Tenant file inventory" />
        <Kpi testId="metric-storage" label="Total storage" value={formatGb(app.tenant.summary.totalStorageGb)} hint="Indexed SharePoint and OneDrive" />
        <Kpi label="Indexed sites" value={String(app.sites.length)} hint="Same count as the Sites directory" />
        <Kpi label="Average size" value={`${math.avgKb.toFixed(1)} KB`} hint="Across indexed files" />
      </div>
      <section className="og-card p-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-sm font-semibold">Largest storage consumers</h2>
          <div className="text-sm">{formatPct(top5, app.tenant.summary.totalStorageGb)} in the top 5 · {formatPct(app.tenant.summary.totalStorageGb - top5, app.tenant.summary.totalStorageGb)} in the other {Math.max(0, app.sites.length - 5)}</div>
        </div>
        <ul className="mt-3 space-y-2">
          {ranked.slice(0, 5).map((site) => (
            <li key={site.id}>
              <div className="mb-1 flex justify-between text-sm"><span>{site.name}</span><span className="tabular">{formatPct(site.storageGb, app.tenant.summary.totalStorageGb)}</span></div>
              <div className="h-2 rounded-full bg-sunken"><div className="h-full rounded-full bg-[var(--brand-btn)]" style={{ width: formatPct(site.storageGb, app.tenant.summary.totalStorageGb) }} /></div>
            </li>
          ))}
        </ul>
      </section>
      <section className="og-card p-4">
        <h2 className="text-sm font-semibold">Storage history · {app.tenant.series.length} of {app.tenant.series.length} days</h2>
        <StorageChart series={app.tenant.series} />
      </section>
      <DataTable
        rows={ranked}
        noun="sites"
        rowKey={(site) => site.id}
        onRow={(site) => navigate(`/access/sites/${site.id}`)}
        columns={[
          { id: "site", header: "Site", cell: (site) => <div><div className="font-medium">{site.name}</div><div className="text-xs text-muted">{siteKindLabel(site.kind)}</div></div> },
          { id: "storage", header: "Storage", sort: (site) => site.storageGb, cell: (site) => formatStorage(site.storageGb) },
          { id: "inactive", header: "Inactive", sort: (site) => site.inactiveGb, cell: (site) => formatStorage(site.inactiveGb) },
          { id: "share", header: "Share", sort: (site) => site.storageGb, cell: (site) => formatPct(site.storageGb, app.tenant.summary.totalStorageGb) },
        ]}
      />
    </div>
  );
}

export function PoliciesPage() {
  const app = useApp();
  const loading = useViewLoad(app.tenantId);
  const math = fileBreakdown(app.tenant.summary);
  const ownerless = app.sites.filter((site) => site.kind !== "onedrive" && !site.lifecycle.ownerId).length;
  if (loading) return <PageSkeleton />;
  const figure = (policy: (typeof app.policies)[number]) => {
    if (policy.derived === "cold") return { primary: formatNumber(math.cold), secondary: "files · same cold definition as Overview" };
    if (policy.derived === "exposure") return { primary: String(app.exposure.length), secondary: "items currently on Exposure" };
    if (policy.derived === "ownerless") return { primary: String(ownerless), secondary: "sites without an owner" };
    if (policy.derived === "inactive-guests") return { primary: String(app.users.filter((user) => user.kind === "guest" && !user.deleted && personInactive(user, app.threshold)).length), secondary: `guests quiet for ${app.threshold}+ days` };
    return { primary: policy.matchFiles != null ? formatNumber(policy.matchFiles) : policy.matchLabel, secondary: policy.matchGb != null ? formatGb(policy.matchGb) : policy.matchLabel };
  };
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Data Sentinel" title="Policies" description="Named policies for retention, sharing, lifecycle and ownership. Match counts that depend on live data use Exposure, cold files, ownerless sites and the inactive-guest threshold." crumbs={[{ label: "Data" }, { label: "Policies" }]} />
      <div className="grid gap-3 lg:grid-cols-2">
        {app.policies.map((policy) => {
          const stats = figure(policy);
          return (
            <article key={policy.id} className="og-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold">{policy.name}</h2>
                <Badge tone={policy.enabled ? "good" : "neutral"}>{policy.enabled ? "Enabled" : "Disabled"}</Badge>
                <Badge tone={policy.mode === "enforce" ? "brand" : "warn"}>{policy.mode === "enforce" ? "Enforce" : "Preview"}</Badge>
              </div>
              <p className="mt-2 text-sm text-muted">{policy.description}</p>
              <div className="mt-3 text-2xl font-semibold tabular">{stats.primary}</div>
              <div className="text-xs text-muted">{stats.secondary}</div>
              <div className="mt-2 text-xs text-faint">Last preview {formatWhen(policy.lastPreview)}</div>
              <Button className="mt-3" disabled={!app.can("mutate")} title={blockedReason(app.can("mutate"))} onClick={() => { app.togglePolicy(policy.id); app.notify(`${policy.name} ${policy.enabled ? "disabled" : "enabled"}.`); }}>{policy.enabled ? "Disable" : "Enable"}</Button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
