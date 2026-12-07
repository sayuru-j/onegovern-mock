import { Link } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { governanceScore, sweepRows, userStats } from "@/data/metrics";
import { formatWhen } from "@/lib/format";
import { Badge, Kpi, PageHeader, PageSkeleton, useViewLoad } from "@/components/kit";

export function AccessHomePage() {
  const app = useApp();
  const loading = useViewLoad(app.tenantId);
  const score = governanceScore({ users: app.users, sites: app.sites, groups: app.groups, exposure: app.exposure, policies: app.policies, threshold: app.threshold, summary: app.tenant.summary });
  const people = userStats(app.users, app.threshold);
  const sweep = sweepRows(app.users, app.sites, app.breakGlassIds, app.threshold, "standard").filter((row) => !row.protected);
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AccessCTRL"
        title="Risk summary"
        description="The landing view for access. Counts come from the last cached runs of Outsider, Exposure and Sweep, so the risk tools do not open blank."
        meta={`People threshold ${app.threshold} days · ${people.total} accounts`}
      />
      <div className="grid gap-3 md:grid-cols-3">
        <Kpi label="Inactive guests" value={String(score.inactiveGuests)} hint={`Last outsider run ${formatWhen(app.tenant.scans.outsider)}`} to="/access/outsider" linkLabel="Open Outsider" testId="risk-guests" />
        <Kpi label="Broadly shared items" value={String(score.broad)} hint={`${score.anon} anonymous links · last exposure run ${formatWhen(app.tenant.scans.exposure)}`} to="/access/exposure" linkLabel="Open Exposure" />
        <Kpi label="Stale access candidates" value={String(sweep.length)} hint={`Standard preset · last sweep ${formatWhen(app.lastSweepRun)}`} to="/access/sweep" linkLabel="Open Sweep" />
      </div>
      <section className="og-card overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold">What needs a person</h2>
          <p className="text-xs text-muted">These rows are already loaded. You do not have to press Detect or Scan to see them.</p>
        </div>
        <ul>
          {sweep.slice(0, 8).map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
              <div>
                <div className="text-sm font-medium">{row.principal}</div>
                <div className="text-xs text-muted">{row.email} · {row.detail}</div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={row.reason === "Inactive" ? "warn" : "bad"}>{row.reason}</Badge>
                <Link className="text-xs font-medium text-brand" to={row.userId ? `/access/users/${row.userId}` : "/access/sweep"}>Open</Link>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
