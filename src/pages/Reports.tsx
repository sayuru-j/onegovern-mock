import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { NOW } from "@/data/metrics";
import { downloadCsv, formatWhen } from "@/lib/format";
import { Badge, Button, DataTable, PageHeader, PageSkeleton, useViewLoad } from "@/components/kit";

export function ReportsPage() {
  const app = useApp();
  const [params] = useSearchParams();
  const loading = useViewLoad(app.tenantId);
  const [reportId, setReportId] = useState(params.get("report") ?? app.tenant.reportCatalog[0].id);
  const [userQuery, setUserQuery] = useState("");
  const [userId, setUserId] = useState(params.get("user") ?? "");
  const [siteQuery, setSiteQuery] = useState("");
  const [siteId, setSiteId] = useState("");
  const [area, setArea] = useState("all");
  const report = app.tenant.reportCatalog.find((item) => item.id === reportId) ?? app.tenant.reportCatalog[0];
  const people = useMemo(() => app.users.filter((user) => !user.deleted && `${user.displayName} ${user.email}`.toLowerCase().includes(userQuery.trim().toLowerCase())).slice(0, 6), [app.users, userQuery]);
  const sites = useMemo(() => app.sites.filter((site) => site.name.toLowerCase().includes(siteQuery.trim().toLowerCase())).slice(0, 6), [app.sites, siteQuery]);
  const catalog = app.tenant.reportCatalog.filter((item) => area === "all" || item.area === area);
  if (loading) return <PageSkeleton />;
  const generate = () => {
    const id = `rr-${Date.now()}`;
    const scope = [people.find((user) => user.id === userId)?.displayName, sites.find((site) => site.id === siteId)?.name].filter(Boolean).join(" · ") || "Tenant";
    app.addReport({ id, reportId: report.id, name: report.name, status: "Running", requestedAt: NOW, finishedAt: null, rows: null, scope, error: null });
    window.setTimeout(() => {
      app.finishReport(id, 24 + Math.round(Math.random() * 40));
      app.notify(`${report.name} finished.`);
    }, 700);
  };
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Reports" title="Reports" description="AccessCTRL, Data Sentinel and governance reports, with a history so you do not have to keep a report id. Site and person pickers search the directory instead of loading every row up front." crumbs={[{ label: "Reports" }]} />
      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="space-y-2">
          <select className="og-input w-full" value={area} onChange={(event) => setArea(event.target.value)} aria-label="Area">
            <option value="all">All areas</option>
            <option>AccessCTRL</option>
            <option>Data Sentinel</option>
            <option>Governance</option>
          </select>
          {catalog.map((item) => (
            <button key={item.id} className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${item.id === report.id ? "border-[var(--brand-btn)] bg-[var(--brand-soft)]" : "border-line"}`} onClick={() => setReportId(item.id)}>
              <div className="font-medium">{item.name}</div>
              <div className="text-xs text-muted">{item.area}</div>
            </button>
          ))}
        </div>
        <section className="og-card p-4">
          <h2 className="text-lg font-semibold">{report.name}</h2>
          <p className="mt-1 text-sm text-muted">{report.description}</p>
          {report.needs.includes("user") && (
            <label className="mt-3 block text-sm">Person
              <input className="og-input mt-1 w-full" value={userQuery} placeholder="Type a name" onChange={(event) => setUserQuery(event.target.value)} />
              <div className="mt-1">{people.map((user) => <button type="button" key={user.id} className={`mr-1 mt-1 rounded-full px-2 py-1 text-xs ${userId === user.id ? "bg-[var(--brand-btn)] text-white" : "bg-sunken"}`} onClick={() => { setUserId(user.id); setUserQuery(user.displayName); }}>{user.displayName}</button>)}</div>
            </label>
          )}
          {report.needs.includes("site") && (
            <label className="mt-3 block text-sm">Site
              <input className="og-input mt-1 w-full" value={siteQuery} placeholder={`Type to search ${app.sites.length} sites`} onChange={(event) => setSiteQuery(event.target.value)} />
              <div className="mt-1">{sites.map((site) => <button type="button" key={site.id} className={`mr-1 mt-1 rounded-full px-2 py-1 text-xs ${siteId === site.id ? "bg-[var(--brand-btn)] text-white" : "bg-sunken"}`} onClick={() => { setSiteId(site.id); setSiteQuery(site.name); }}>{site.name}</button>)}</div>
            </label>
          )}
          <Button className="mt-4" variant="primary" onClick={generate}>Generate</Button>
        </section>
      </div>
      <div>
        <h2 className="mb-2 text-sm font-semibold">History</h2>
        <DataTable
          rows={app.reportRuns}
          noun="runs"
          rowKey={(run) => run.id}
          columns={[
            { id: "name", header: "Report", cell: (run) => run.name },
            { id: "scope", header: "Scope", cell: (run) => run.scope },
            { id: "status", header: "Status", cell: (run) => <Badge tone={run.status === "Failed" ? "bad" : run.status === "Running" ? "warn" : "good"}>{run.status}</Badge> },
            { id: "when", header: "Requested (UTC)", cell: (run) => formatWhen(run.requestedAt) },
            { id: "rows", header: "Rows", cell: (run) => run.rows ?? "—" },
            { id: "act", header: "", cell: (run) => run.status === "Failed" ? <Button onClick={(event) => { event.stopPropagation(); app.retryReport(run.id); app.notify("Report retried."); }}>Retry</Button> : run.status === "Succeeded" ? <Button onClick={(event) => { event.stopPropagation(); downloadCsv(`${run.name}.csv`, [["Report", run.name], ["Scope", run.scope], ["Rows", String(run.rows)]]); app.notify("Report downloaded."); }}>Download</Button> : null },
          ]}
        />
      </div>
    </div>
  );
}
