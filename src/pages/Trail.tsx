import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { RANGE_END, RANGE_START } from "@/data/metrics";
import type { AuditEvent } from "@/data/types";
import { downloadCsv, formatWhen } from "@/lib/format";
import { Badge, Button, Callout, DataTable, EmptyState, PageHeader, PageSkeleton, Tabs, useViewLoad } from "@/components/kit";

export function TrailPage() {
  const app = useApp();
  const [params] = useSearchParams();
  const loading = useViewLoad(app.tenantId);
  const [tab, setTab] = useState("timeline");
  const [from, setFrom] = useState(RANGE_START);
  const [to, setTo] = useState(RANGE_END);
  const [query, setQuery] = useState("");
  const [actor, setActor] = useState(params.get("actor") ?? "");
  const [site, setSite] = useState(params.get("site") ?? "");
  const [applied, setApplied] = useState({ from: RANGE_START, to: RANGE_END, query: "", actor: params.get("actor") ?? "", site: params.get("site") ?? "" });
  const [groupDays, setGroupDays] = useState(true);
  const [objectName, setObjectName] = useState(app.tenant.events.find((event) => event.category === "permission")?.objectName ?? "");
  const permissionEvents = [...app.trail, ...app.tenant.events].filter((event) => event.category === "permission");
  const filtered = useMemo(() => permissionEvents.filter((event) => inRange(event, applied.from, applied.to) && (!applied.actor || event.actorId === applied.actor) && (!applied.site || event.siteId === applied.site) && `${event.operation} ${event.actorName} ${event.objectName} ${event.siteName}`.toLowerCase().includes(applied.query.toLowerCase())), [permissionEvents, applied]);
  const objectEvents = permissionEvents.filter((event) => event.objectName.toLowerCase().includes(objectName.trim().toLowerCase()));
  if (loading) return <PageSkeleton />;
  const exportRows = [["When", "Operation", "Actor", "Object", "Location", "Detail"], ...filtered.map((event) => [formatWhen(event.at), event.operation, event.actorName, event.objectName, event.siteName, event.detail])];
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AccessCTRL"
        title="Trail"
        description="Permission changes, by time and by object. These are the same permission events Activity Explorer shows for this window. The end date is today, 7 Dec 2026."
        crumbs={[{ label: "Access", to: "/access" }, { label: "Trail" }]}
        actions={<Button onClick={() => { downloadCsv("trail.csv", exportRows); app.notify("Evidence CSV downloaded."); }}>Export CSV</Button>}
      />
      <Callout tone="info" title={`${permissionEvents.length} permission events in the default window`}>
        Activity Explorer also lists file activity. Trail stays on permission changes: group membership, sharing links and unique permissions.
      </Callout>
      <Tabs tabs={[{ id: "timeline", label: "Timeline", count: filtered.length }, { id: "object", label: "Object history", count: objectEvents.length }]} value={tab} onChange={setTab} />
      {tab === "timeline" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input className="og-input" type="date" value={from} onChange={(event) => setFrom(event.target.value)} aria-label="From" />
            <input className="og-input" type="date" value={to} onChange={(event) => setTo(event.target.value)} aria-label="To" />
            <input className="og-input min-w-[200px] flex-1" placeholder="Search operation, actor, object or site" value={query} onChange={(event) => setQuery(event.target.value)} />
            <select className="og-input" value={actor} onChange={(event) => setActor(event.target.value)} aria-label="Actor">
              <option value="">Any actor</option>
              {app.users.filter((user) => !user.deleted).slice(0, 40).map((user) => <option key={user.id} value={user.id}>{user.displayName}</option>)}
            </select>
            <select className="og-input" value={site} onChange={(event) => setSite(event.target.value)} aria-label="Site">
              <option value="">Any location</option>
              {app.sites.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <Button variant="primary" onClick={() => setApplied({ from, to, query, actor, site })}>Apply filters</Button>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={groupDays} onChange={(event) => setGroupDays(event.target.checked)} /> Group by day</label>
            <Button onClick={() => { navigator.clipboard.writeText(window.location.href); app.notify("Share link copied."); }}>Copy share link</Button>
          </div>
          {filtered.length === 0 ? <EmptyState title="No permission events in this window" body="Widen the dates or clear the actor. Activity Explorer may still show file views." /> : groupDays ? <Grouped events={filtered} /> : <EventTable events={filtered} />}
        </div>
      )}
      {tab === "object" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input className="og-input min-w-[240px] flex-1" value={objectName} onChange={(event) => setObjectName(event.target.value)} aria-label="Object" placeholder="Object name" />
          </div>
          {objectName.trim() && objectEvents.length === 0 ? <EmptyState title="No history for that object" body="Try a file or group name from the timeline, such as the engagement letter or a group." /> : <EventTable events={objectEvents} />}
        </div>
      )}
    </div>
  );
}

function inRange(event: AuditEvent, from: string, to: string) {
  const day = event.at.slice(0, 10);
  return day >= from && day <= to;
}

function Grouped({ events }: { events: AuditEvent[] }) {
  const days = [...new Set(events.map((event) => event.at.slice(0, 10)))];
  return (
    <div className="space-y-4">
      {days.map((day) => (
        <section key={day}>
          <h2 className="mb-2 text-sm font-semibold">{formatWhen(`${day}T00:00:00Z`, false)}</h2>
          <EventTable events={events.filter((event) => event.at.startsWith(day))} />
        </section>
      ))}
    </div>
  );
}

function EventTable({ events }: { events: AuditEvent[] }) {
  return (
    <DataTable
      rows={events}
      noun="events"
      initialPageSize={10}
      rowKey={(event) => event.id}
      columns={[
        { id: "at", header: "When (UTC)", cell: (event) => formatWhen(event.at) },
        { id: "op", header: "Operation", cell: (event) => <Badge tone="brand">{event.operation}</Badge> },
        { id: "actor", header: "Actor", cell: (event) => event.actorName },
        { id: "object", header: "Object", cell: (event) => <div><div>{event.objectName}</div>{event.objectNote && <div className="text-xs text-muted">{event.objectNote}</div>}</div> },
        { id: "where", header: "Location", cell: (event) => event.siteName },
      ]}
    />
  );
}
