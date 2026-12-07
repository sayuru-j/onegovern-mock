import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { RANGE_END, RANGE_START } from "@/data/metrics";
import { formatWhen } from "@/lib/format";
import { Badge, Button, Callout, EmptyState, PageHeader, PageSkeleton, Tabs, useViewLoad } from "@/components/kit";

export function LensPage() {
  const app = useApp();
  const [params] = useSearchParams();
  const counsel = app.users.find((user) => user.key === "counsel");
  const loading = useViewLoad(app.tenantId);
  const [userId, setUserId] = useState(params.get("user") ?? counsel?.id ?? "");
  const [tab, setTab] = useState("overview");
  const [tree, setTree] = useState("effective");
  const [synced, setSynced] = useState(false);
  const [from, setFrom] = useState(RANGE_START);
  const [to, setTo] = useState(RANGE_END);
  const user = app.users.find((item) => item.id === userId);
  const activity = useMemo(() => (user?.lens ?? []).filter((grant) => grant.used && grant.lastUsed && grant.lastUsed.slice(0, 10) >= from && grant.lastUsed.slice(0, 10) <= to), [user, from, to]);
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AccessCTRL"
        title="Lens"
        description="What one person can reach. Results load from the last crawl, so you do not start from an empty page."
        crumbs={[{ label: "Access", to: "/access" }, { label: "Lens" }]}
        meta={`Permission crawl ${formatWhen(app.tenant.scans.lens)}${synced ? " · a fresh crawl is queued" : ""}`}
      />
      <Callout tone="info" title="Activity and effective access are different">
        Activity lists places this person has actually worked. Effective access is the latest permission crawl, including places they can open but have not used. Use effective access before you remove anything. Sync queues a new crawl and keeps these results on screen while it runs.
      </Callout>
      <div className="flex flex-wrap gap-2">
        <select className="og-input min-w-[240px]" value={userId} aria-label="Person" onChange={(event) => setUserId(event.target.value)}>
          <option value="">Choose a person</option>
          {app.users.filter((item) => !item.deleted).map((item) => <option key={item.id} value={item.id}>{item.displayName} · {item.email}</option>)}
        </select>
        <input className="og-input" type="date" value={from} onChange={(event) => setFrom(event.target.value)} aria-label="From" />
        <input className="og-input" type="date" value={to} onChange={(event) => setTo(event.target.value)} aria-label="To" />
        <Button variant="primary" disabled={!user} onClick={() => app.notify(user ? `Loaded cached access for ${user.displayName}.` : "Choose a person")}>Load</Button>
        <Button title="Queues a fresh permission crawl. Cached results stay visible." disabled={!user} onClick={() => { setSynced(true); app.notify("Crawl queued. Cached effective access is still shown."); }}>Sync</Button>
      </div>
      {!user ? (
        <EmptyState title="Choose a person" body="Pick someone above. Their last crawl loads immediately. You do not need to run a scan first." />
      ) : (
        <>
          <Tabs tabs={[{ id: "overview", label: "Overview" }, { id: "tree", label: "Access tree" }, { id: "unique", label: "Unique permissions", count: user.lens.reduce((sum, grant) => sum + grant.unique.length, 0) }]} value={tab} onChange={setTab} />
          {tab === "overview" && (
            <div className="grid gap-3 sm:grid-cols-3">
              <article className="og-card p-4"><div className="text-xs text-muted">Effective sites</div><div className="text-2xl font-semibold tabular">{user.lens.length}</div><p className="text-xs text-muted">From the permission crawl, used or not.</p></article>
              <article className="og-card p-4"><div className="text-xs text-muted">Used in this window</div><div className="text-2xl font-semibold tabular">{activity.length}</div><p className="text-xs text-muted">Activity only. The date range applies here.</p></article>
              <article className="og-card p-4"><div className="text-xs text-muted">Not used</div><div className="text-2xl font-semibold tabular">{user.lens.filter((grant) => !grant.used).length}</div><p className="text-xs text-muted">They can open these, but have not.</p></article>
            </div>
          )}
          {tab === "tree" && (
            <div className="space-y-3">
              <Tabs tabs={[{ id: "effective", label: "Effective (crawler)" }, { id: "activity", label: "Activity" }]} value={tree} onChange={setTree} />
              <p className="text-xs text-muted">{tree === "effective" ? "Effective (crawler) is the permission snapshot. It ignores the date range because a permission is not an event." : "Activity is limited to the date range and only includes places they have used."}</p>
              <GrantList grants={tree === "effective" ? user.lens : activity} empty="No activity in this date range. Effective access may still list sites." />
            </div>
          )}
          {tab === "unique" && (
            user.lens.some((grant) => grant.unique.length) ? (
              <ul className="space-y-2">
                {user.lens.flatMap((grant) => grant.unique.map((item) => (
                  <li key={`${grant.siteId}-${item.object}`} className="og-card px-4 py-3 text-sm">
                    <span className="font-medium">{item.object}</span> · {item.permission} · {grant.siteName}
                    <div className="text-xs text-muted">Broken inheritance. {grant.used ? "Also seen in activity." : "Not used in this period."}</div>
                  </li>
                )))}
              </ul>
            ) : <EmptyState title="No unique permissions" body="This person reaches sites through groups. Nothing has broken inheritance." />
          )}
        </>
      )}
    </div>
  );
}

function GrantList({ grants, empty }: { grants: { siteId: string; siteName: string; role: string; via: string; used: boolean; lastUsed: string | null }[]; empty: string }) {
  if (grants.length === 0) return <EmptyState title="Nothing in this view" body={empty} />;
  return (
    <ul className="space-y-2">
      {grants.map((grant) => (
        <li key={`${grant.siteId}-${grant.via}`} className="og-card flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
          <div>
            <div className="font-medium">{grant.siteName}</div>
            <div className="text-xs text-muted">{grant.role} · {grant.via}</div>
          </div>
          <Badge tone={grant.used ? "good" : "warn"}>{grant.used ? `Used ${formatWhen(grant.lastUsed, false)}` : "Not used"}</Badge>
        </li>
      ))}
    </ul>
  );
}
