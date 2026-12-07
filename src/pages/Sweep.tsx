import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { sweepRows, type SweepRow } from "@/data/metrics";
import { formatWhen } from "@/lib/format";
import { blockedReason } from "@/components/shell";
import { Badge, Button, Callout, ConfirmDialog, DataTable, PageHeader, PageSkeleton, Tabs, useViewLoad } from "@/components/kit";

export function SweepPage() {
  const app = useApp();
  const [params] = useSearchParams();
  const loading = useViewLoad(app.tenantId);
  const [tab, setTab] = useState("candidates");
  const [preset, setPreset] = useState<"quick" | "standard" | "full">("standard");
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [selected, setSelected] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [enable, setEnable] = useState(false);
  const [execute, setExecute] = useState(false);
  const [principal, setPrincipal] = useState("");
  const rows = useMemo(() => sweepRows(app.users, app.sites, app.breakGlassIds, app.threshold, preset).filter((row) => `${row.principal} ${row.email} ${row.reason}`.toLowerCase().includes(query.trim().toLowerCase())), [app.users, app.sites, app.breakGlassIds, app.threshold, preset, query]);
  const actionable = rows.filter((row) => !row.protected);
  const canExecute = app.liveRemoval && app.breakGlassIds.length > 0 && reason.trim().length >= 8 && selected.length > 0 && app.can("danger");
  if (loading) return <PageSkeleton />;
  const findings = [
    { title: "Sign-in blocked with access", count: rows.filter((row) => row.reason === "Sign-in blocked").length },
    { title: "Deleted with residual grants", count: rows.filter((row) => row.reason === "Deleted").length },
    { title: "Inactive under the current threshold", count: rows.filter((row) => row.reason === "Inactive").length },
    { title: "Unresolved principals", count: rows.filter((row) => row.reason === "Unresolved").length },
  ];
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AccessCTRL"
        title="Sweep"
        description="Stale access: blocked, deleted, unresolved and inactive accounts that still have grants. The standard list is already loaded."
        crumbs={[{ label: "Access", to: "/access" }, { label: "Sweep" }]}
        meta={`Last dry run ${formatWhen(app.lastSweepRun)} · stored for the tenant`}
      />
      <Callout tone={app.liveRemoval ? "bad" : "warn"} title={app.liveRemoval ? "Live removal is enabled" : "Live removal is disabled"}>
        {app.liveRemoval
          ? "Execute stays off until you select candidates, keep the break-glass allowlist, and write an audit reason."
          : "Dry runs are available. Execute is off, and it stays off until a governance admin enables live removal."}
      </Callout>
      <Tabs tabs={[{ id: "candidates", label: "Candidates", count: rows.length }, { id: "findings", label: "Findings" }, { id: "auto", label: "Automatic scan" }, { id: "live", label: "Live removal" }]} value={tab} onChange={setTab} />
      {tab === "candidates" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(["quick", "standard", "full"] as const).map((item) => (
              <Button key={item} variant={preset === item ? "primary" : "soft"} onClick={() => setPreset(item)}>{item[0].toUpperCase() + item.slice(1)}</Button>
            ))}
            <input className="og-input min-w-[200px] flex-1" placeholder="Search candidates" value={query} onChange={(event) => setQuery(event.target.value)} />
            <Button onClick={() => { app.markSweepRun(); app.notify("Candidates refreshed. Nothing was removed."); }}>Refresh candidates</Button>
          </div>
          <p className="text-xs text-muted">Quick is blocked, deleted and unresolved. Standard adds inactive guests and unlicensed people. Full adds every inactive member. Service accounts are excluded. Protected accounts are shown but cannot be selected.</p>
          <DataTable
            rows={rows}
            noun="candidates"
            resetKey={`${preset}-${query}`}
            rowKey={(row) => row.id}
            columns={[
              { id: "pick", header: "", cell: (row) => <input type="checkbox" disabled={row.protected} checked={selected.includes(row.id)} onClick={(event) => event.stopPropagation()} onChange={() => setSelected((current) => current.includes(row.id) ? current.filter((id) => id !== row.id) : [...current, row.id])} aria-label={`Select ${row.principal}`} /> },
              { id: "who", header: "Principal", cell: (row) => <div><div className="font-medium">{row.principal}</div><div className="text-xs text-muted">{row.email}</div></div> },
              { id: "reason", header: "Why", cell: (row) => <Badge tone={row.protected ? "neutral" : row.reason === "Inactive" ? "warn" : "bad"}>{row.protected ? "Protected" : row.reason}</Badge> },
              { id: "access", header: "Access", sort: (row: SweepRow) => row.accessCount, cell: (row) => `${row.accessCount} grants · ${row.sites.join(", ")}` },
              { id: "detail", header: "Detail", cell: (row) => <span className="text-muted">{row.detail}</span> },
            ]}
          />
          <Button disabled={!app.can("mutate") || selected.length === 0} title={blockedReason(app.can("mutate"))} onClick={() => { app.markSweepRun(); app.notify(`Dry run recorded for ${selected.length} candidates. No access was removed.`); }}>Cleanup dry run ({selected.length})</Button>
        </div>
      )}
      {tab === "findings" && (
        <div className="grid gap-3 md:grid-cols-2">
          {findings.map((finding) => (
            <article key={finding.title} className="og-card p-4">
              <div className="text-2xl font-semibold tabular">{finding.count}</div>
              <div className="text-sm">{finding.title}</div>
              <p className="text-xs text-muted">From the {preset} preset and the {app.threshold}-day inactive threshold.</p>
            </article>
          ))}
        </div>
      )}
      {tab === "auto" && (
        <section className="og-card space-y-2 p-4 text-sm">
          <div className="flex items-center gap-2"><span className="font-semibold">Worker</span><Badge tone="good">Healthy</Badge></div>
          <p>Schedule: weekly, Sundays 02:00 UTC, dry run only.</p>
          <p>Live removal: {app.liveRemoval ? "enabled" : "unavailable"}.</p>
          <p>Last run: {formatWhen(app.lastSweepRun)}. Status is stored for the tenant and is not cleared when this page reloads.</p>
          <Button onClick={() => { app.markSweepRun(); app.notify("Automatic dry run recorded. No access was removed."); }}>Run scan dry run</Button>
        </section>
      )}
      {tab === "live" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="og-card p-4">
            <h2 className="text-sm font-semibold">Dry run</h2>
            <p className="mt-1 text-sm text-muted">{actionable.length} candidates can be rehearsed. Protected accounts are skipped.</p>
            <Button className="mt-3" onClick={() => { app.markSweepRun(); app.notify("Dry run finished. No access was removed."); }}>Run dry run</Button>
          </section>
          <section className="rounded-xl border border-[var(--bad)]/40 bg-[var(--bad-soft)] p-4">
            <h2 className="text-sm font-semibold text-[var(--bad)]">Danger zone · live removal</h2>
            <ul className="mt-2 space-y-1 text-sm text-muted">
              <li>{app.liveRemoval ? "Live removal is enabled." : "Live removal is disabled."}</li>
              <li>{app.breakGlassIds.length} break-glass accounts are protected.</li>
              <li>{selected.length} candidates selected on the Candidates tab.</li>
            </ul>
            <label className="mt-3 block text-sm">Audit reason
              <textarea className="og-input mt-1 h-20 w-full py-2" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="At least 8 characters" disabled={!app.liveRemoval} />
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              {!app.liveRemoval && <Button variant="danger" disabled={!app.can("danger")} title={blockedReason(app.can("danger"))} onClick={() => setEnable(true)}>Enable live removal</Button>}
              <Button variant="danger" disabled={!canExecute} title={!app.liveRemoval ? "Live removal is disabled." : app.breakGlassIds.length === 0 ? "Add a break-glass account first." : reason.trim().length < 8 ? "Enter an audit reason." : selected.length === 0 ? "Select candidates first." : blockedReason(app.can("danger"))} onClick={() => setExecute(true)}>Execute</Button>
            </div>
          </section>
          <section className="og-card p-4 lg:col-span-2">
            <h2 className="text-sm font-semibold">Break-glass allowlist</h2>
            <p className="mt-1 text-xs text-muted">Live removal cannot run against an empty allowlist, and it never removes these accounts.</p>
            <ul className="mt-2 space-y-1 text-sm">
              {app.breakGlassIds.map((id) => {
                const person = app.users.find((user) => user.id === id);
                return <li key={id} className="flex items-center justify-between">{person?.displayName ?? id} <span className="text-xs text-muted">{person?.email}</span></li>;
              })}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <select className="og-input" value={principal} onChange={(event) => setPrincipal(event.target.value)}>
                <option value="">Add a protected account</option>
                {app.users.filter((user) => !user.deleted && !app.breakGlassIds.includes(user.id)).slice(0, 30).map((user) => <option key={user.id} value={user.id}>{user.displayName}</option>)}
              </select>
              <Button disabled={!principal || !app.can("danger")} title={blockedReason(app.can("danger"))} onClick={() => { app.addBreakGlass(principal); setPrincipal(""); app.notify("Added to the break-glass allowlist."); }}>Add</Button>
            </div>
          </section>
        </div>
      )}
      <ConfirmDialog open={enable} title="Enable live removal" body="Dry runs stay available. Execute still requires an audit reason, a break-glass allowlist and selected candidates." confirmLabel="Enable live removal" requireText="ENABLE" onClose={() => setEnable(false)} onConfirm={() => { app.setLiveRemoval(true); app.notify("Live removal is enabled. Execute is still gated."); }} />
      <ConfirmDialog open={execute} title="Execute live removal" body={`Remove access for ${selected.length} selected candidates. Break-glass accounts are skipped. This demo records the decision and does not call Microsoft 365.`} confirmLabel="Execute" requireText={app.tenant.short.toUpperCase()} onClose={() => setExecute(false)} onConfirm={() => { app.markSweepRun(); setSelected([]); app.notify("Live removal recorded. Protected accounts were skipped."); }} />
    </div>
  );
}
