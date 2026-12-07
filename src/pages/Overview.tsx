import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRightIcon } from "@heroicons/react/24/outline";
import { useApp } from "@/context/AppContext";
import { fileBreakdown, governanceScore, userStats } from "@/data/metrics";
import { formatGb, formatNumber, formatPct, formatWhen } from "@/lib/format";
import { ActivityChart, StorageChart } from "@/components/charts";
import { Badge, BarMeter, Button, Callout, Dialog, FileMath, Kpi, PageHeader, PageSkeleton, ScoreRing, useViewLoad } from "@/components/kit";

const CARDS = [
  { id: "files", label: "Total files" },
  { id: "storage", label: "Total storage" },
  { id: "hot", label: "Hot files" },
  { id: "cold", label: "Cold files" },
  { id: "never", label: "Never accessed" },
  { id: "inactive", label: "Inactive storage" },
];

export function OverviewPage() {
  const app = useApp();
  const [nonce, setNonce] = useState(0);
  const [customize, setCustomize] = useState(false);
  const loading = useViewLoad(`${app.tenantId}-${nonce}`);
  const math = fileBreakdown(app.tenant.summary);
  const score = governanceScore({
    users: app.users,
    sites: app.sites,
    groups: app.groups,
    exposure: app.exposure,
    policies: app.policies,
    threshold: app.threshold,
    summary: app.tenant.summary,
  });
  const people = userStats(app.users, app.threshold);
  if (loading) return <PageSkeleton />;
  const show = (id: string) => !app.hiddenKpis.includes(id);
  const subs = [
    ["Access hygiene", score.access],
    ["External sharing", score.external],
    ["Data lifecycle", score.lifecycle],
    ["Ownership", score.ownership],
    ["Policy coverage", score.policy],
  ] as const;
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Home"
        title="Overview"
        description={`Governance home for ${app.tenant.name}. The cards below use the same inventory, the same cold definition and the same inactive-people threshold everywhere else.`}
        meta={`Summary updated ${formatWhen(app.tenant.summary.assessedAt)} · source scan ${formatWhen(app.tenant.summary.scanAt)}`}
        actions={
          <>
            <Button onClick={() => setNonce((value) => value + 1)}>Refresh</Button>
            <Button variant="primary" onClick={() => setCustomize(true)}>Customize</Button>
          </>
        }
      />
      <section className="og-card grid gap-6 p-5 lg:grid-cols-[180px_minmax(0,1fr)]">
        <div className="flex flex-col items-center">
          <ScoreRing value={score.overall} />
          <div className="text-center text-xs text-muted" data-testid="score">{score.overall} now · {app.tenant.previousScore} on 7 Nov</div>
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">Executive governance score</h2>
            <Badge tone={score.overall >= 80 ? "good" : "warn"}>{score.external <= score.access ? "External sharing is the weak area" : "Access hygiene is the weak area"}</Badge>
          </div>
          <p className="mt-1 max-w-3xl text-sm text-muted">Higher is healthier. The score is calculated from stale access, inactive guests, broad sharing, ownerless sites and enabled policies. It updates when you remove a link or assign an owner.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {subs.map(([label, value]) => (
              <div key={label}>
                <div className="mb-1 flex justify-between text-xs"><span>{label}</span><span className="tabular">{value}</span></div>
                <BarMeter value={value} tone={value >= 80 ? "good" : value >= 65 ? "warn" : "bad"} />
              </div>
            ))}
          </div>
          <ul className="mt-4 grid gap-2 md:grid-cols-2">
            <Driver href="/access/sweep" label={`${score.stale} stale principals still have access`} />
            <Driver href="/access/outsider" label={`${score.inactiveGuests} guests inactive for ${app.threshold}+ days`} />
            <Driver href="/access/exposure" label={`${score.broad} broadly shared items, ${score.anon} anonymous`} />
            <Driver href="/govern/lifecycle" label={`${score.ownerlessSites} sites and ${score.ownerlessGroups} groups have no owner`} />
          </ul>
        </div>
      </section>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {show("files") && <Kpi testId="metric-files" label="Total files" value={formatNumber(app.tenant.summary.totalFiles)} hint="Indexed across SharePoint and OneDrive" to="/data" linkLabel="Open content" />}
        {show("storage") && <Kpi testId="metric-storage" label="Total storage" value={formatGb(app.tenant.summary.totalStorageGb)} hint={`${app.sites.length} sites · average ${math.avgKb.toFixed(1)} KB`} to="/data/storage" linkLabel="Open storage" />}
        {show("hot") && <Kpi testId="metric-hot" label="Hot files" value={formatNumber(app.tenant.summary.hot)} hint="Accessed in the last 30 days" to="/data/files" />}
        {show("cold") && <Kpi testId="metric-cold" label="Cold files" value={formatNumber(math.cold)} hint="No access for 180 days, including old never-accessed files" to="/data/inactivity" />}
        {show("never") && <Kpi testId="metric-never" label="Never accessed" value={formatNumber(app.tenant.summary.neverAccessed)} hint="No recorded access, file is at least 30 days old" to="/data/inactivity" />}
        {show("inactive") && <Kpi testId="metric-inactive-storage" label="Inactive storage" value={formatGb(app.tenant.summary.inactiveStorageGb)} hint="Held by cold files and never-accessed files" to="/data/inactivity" />}
      </div>
      <Callout tone="info" title="One definition, four pages">
        Cold is {formatNumber(math.cold)} here, on Content, on File intelligence and on Inactivity. Inactive people ({formatNumber(people.inactive)} at {app.threshold} days) are a separate setting. <Link className="font-medium text-brand" to="/settings">Change the people threshold</Link>
      </Callout>
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="og-card p-4">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">File activity</h2>
              <p className="text-xs text-muted">Accesses, 7 Nov – 7 Dec. All {app.tenant.series.length} days are present.</p>
            </div>
            <Link className="text-xs font-medium text-brand" to="/data/activity">Activity explorer</Link>
          </div>
          <ActivityChart series={app.tenant.series} />
        </section>
        <section className="og-card p-4">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Storage and activity</h2>
              <p className="text-xs text-muted">Storage history is complete: {app.tenant.series.length} of {app.tenant.series.length} daily buckets. Top 5 sites hold {formatPct(app.sites.slice().sort((a, b) => b.storageGb - a.storageGb).slice(0, 5).reduce((sum, site) => sum + site.storageGb, 0), app.tenant.summary.totalStorageGb)}.</p>
            </div>
          </div>
          <StorageChart series={app.tenant.series} />
          <div className="mt-2 flex gap-4 text-xs text-muted"><span className="text-brand">■ Storage</span><span className="text-[var(--warn)]">■ File activity</span></div>
        </section>
      </div>
      <FileMath summary={app.tenant.summary} />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="og-card p-4">
          <h2 className="text-sm font-semibold">Open alerts</h2>
          <ul className="mt-3 space-y-2">
            {app.alerts.filter((alert) => !alert.acknowledged).map((alert) => (
              <li key={alert.id} className="flex items-start justify-between gap-3 rounded-lg border border-line px-3 py-2">
                <div>
                  <div className="text-sm font-medium">{alert.title}</div>
                  <div className="text-xs text-muted">{alert.detail}</div>
                </div>
                <Link className="text-xs font-medium text-brand" to={alert.href}>View</Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="og-card p-4">
          <h2 className="text-sm font-semibold">Recent permission changes</h2>
          <p className="text-xs text-muted">The same events Trail shows. Activity Explorer includes them too.</p>
          <ul className="mt-3 space-y-2">
            {app.tenant.events.filter((event) => event.category === "permission").slice(0, 5).map((event) => (
              <li key={event.id} className="text-sm">
                <span className="font-medium">{event.operation}</span>
                <span className="text-muted"> · {event.objectName} · {formatWhen(event.at, false)}</span>
              </li>
            ))}
          </ul>
          <Link className="mt-3 inline-block text-xs font-medium text-brand" to="/access/trail">Open Trail</Link>
        </section>
      </div>
      <Dialog open={customize} title="Choose overview cards" onClose={() => setCustomize(false)}>
        <p className="text-sm text-muted">The governance score stays. Hide cards you do not need on this home page.</p>
        <ul className="mt-3 space-y-2">
          {CARDS.map((card) => (
            <li key={card.id}>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!app.hiddenKpis.includes(card.id)} onChange={() => app.toggleKpi(card.id)} />
                {card.label}
              </label>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-end"><Button variant="primary" onClick={() => setCustomize(false)}>Done</Button></div>
      </Dialog>
    </div>
  );
}

function Driver({ href, label }: { href: string; label: string }) {
  return (
    <li>
      <Link className="og-driver" to={href}><span>{label}</span><ChevronRightIcon width={16} height={16} aria-hidden /></Link>
    </li>
  );
}
