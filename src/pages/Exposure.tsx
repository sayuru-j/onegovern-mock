import { useMemo, useState } from "react";
import { useApp } from "@/context/AppContext";
import { formatWhen } from "@/lib/format";
import { blockedReason } from "@/components/shell";
import { Badge, Button, Callout, ConfirmDialog, DataTable, Kpi, PageHeader, PageSkeleton, useViewLoad } from "@/components/kit";

export function ExposurePage() {
  const app = useApp();
  const loading = useViewLoad(app.tenantId);
  const [scope, setScope] = useState("all");
  const [pending, setPending] = useState<string | null>(null);
  const rows = useMemo(() => app.exposure.filter((item) => scope === "all" || item.scope === scope), [app.exposure, scope]);
  const anon = app.exposure.filter((item) => item.scope === "Anonymous link").length;
  const everyone = app.exposure.filter((item) => item.scope === "Everyone").length;
  const except = app.exposure.filter((item) => item.scope === "Everyone except external users").length;
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AccessCTRL"
        title="Exposure"
        description="Content shared with everyone, with everyone except guests, or by an anonymous link. The list is loaded. You do not have to press Load."
        crumbs={[{ label: "Access", to: "/access" }, { label: "Exposure" }]}
        meta={`Snapshot ${formatWhen(app.tenant.scans.exposure)}`}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Everyone" value={String(everyone)} hint="Anyone in the organization" />
        <Kpi label="Everyone except external" value={String(except)} hint="Internal broad links" />
        <Kpi label="Anonymous links" value={String(anon)} hint="Anyone with the link" />
      </div>
      <Callout tone="warn" title="What this list does not do">
        It does not expand nested groups or prove that someone opened the file. Removing a link is a separate confirmed action. The broad-sharing policy uses this same count.
      </Callout>
      <div className="flex flex-wrap gap-2">
        <select className="og-input" value={scope} aria-label="Scope" onChange={(event) => setScope(event.target.value)}>
          <option value="all">All broad sharing</option>
          <option value="Everyone">Everyone</option>
          <option value="Everyone except external users">Everyone except external users</option>
          <option value="Anonymous link">Anonymous link</option>
        </select>
      </div>
      <DataTable
        rows={rows}
        noun="items"
        resetKey={scope}
        rowKey={(item) => item.id}
        columns={[
          { id: "name", header: "Item", cell: (item) => <div className="font-medium">{item.name}</div> },
          { id: "site", header: "Site", cell: (item) => item.siteName },
          { id: "scope", header: "Scope", cell: (item) => <Badge tone={item.scope === "Anonymous link" ? "bad" : "warn"}>{item.scope}</Badge> },
          { id: "by", header: "Shared by", cell: (item) => item.sharedBy },
          { id: "at", header: "When (UTC)", cell: (item) => formatWhen(item.sharedAt) },
          { id: "act", header: "", cell: (item) => <Button variant="danger" disabled={!app.can("danger")} title={blockedReason(app.can("danger"))} onClick={(event) => { event.stopPropagation(); setPending(item.id); }}>Remove link</Button> },
        ]}
      />
      <ConfirmDialog
        open={Boolean(pending)}
        title="Remove sharing link"
        body="The item leaves Exposure and the file is marked internal in the review queue. This demo does not call SharePoint."
        confirmLabel="Remove link"
        requireText="REMOVE"
        onClose={() => setPending(null)}
        onConfirm={() => { if (pending) { app.removeExposure(pending); app.notify("Link removed from the snapshot."); } }}
      />
    </div>
  );
}
