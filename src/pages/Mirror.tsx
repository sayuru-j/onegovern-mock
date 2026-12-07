import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckIcon, ExclamationTriangleIcon, MinusIcon, PlusIcon } from "@heroicons/react/24/outline";
import { useApp } from "@/context/AppContext";
import { NOW } from "@/data/metrics";
import type { AuditEvent, Group, LensGrant, Site, User } from "@/data/types";
import { formatWhen, initials } from "@/lib/format";
import { blockedReason } from "@/components/shell";
import { Badge, Button, Callout, DataTable, EmptyState, ErrorState, PageHeader, PageSkeleton, Tabs, useViewLoad } from "@/components/kit";

type Step = "source" | "diff" | "scope" | "risk" | "confirm" | "run";
type Mode = "mirror" | "add-only" | "replace";
type Change = "added" | "removed" | "same" | "conflict";
type Scope = "Group" | "Team" | "Site" | "Library" | "File";
type RunStatus = "queued" | "running" | "done" | "failed";

interface Atom {
  key: string;
  object: string;
  level: string;
  scope: Scope;
  via: string;
  siteId: string | null;
  siteName: string;
}

interface DiffRow {
  id: string;
  object: string;
  scope: Scope;
  sourceLevel: string | null;
  targetLevel: string | null;
  change: Change;
  via: string;
  siteId: string | null;
  siteName: string;
}

const STEPS: { id: Step; label: string }[] = [
  { id: "source", label: "1. Source and targets" },
  { id: "diff", label: "2. Compare" },
  { id: "scope", label: "3. What to copy" },
  { id: "risk", label: "4. Risk" },
  { id: "confirm", label: "5. Review" },
  { id: "run", label: "6. Run" },
];

const CHANGE_LABEL: Record<Change, string> = { added: "Added", removed: "Removed", same: "Same", conflict: "Conflicting" };

export function MirrorPage() {
  const app = useApp();
  const [params] = useSearchParams();
  const loading = useViewLoad(app.tenantId);
  const [tab, setTab] = useState(params.get("tab") === "history" ? "history" : "mirror");
  const [step, setStep] = useState<Step>("source");
  const [mode, setMode] = useState<Mode>("mirror");
  const [sourceId, setSourceId] = useState(params.get("source") ?? "");
  const [sourceKind, setSourceKind] = useState<"person" | "group" | "template">("person");
  const [templateId, setTemplateId] = useState("");
  const [targets, setTargets] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [changeFilter, setChangeFilter] = useState<"all" | Change>("all");
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set());
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [ticket, setTicket] = useState("");
  const [justification, setJustification] = useState("");
  const [when, setWhen] = useState<"now" | "schedule">("now");
  const [scheduleAt, setScheduleAt] = useState("2026-12-08T09:00");
  const [dry, setDry] = useState(false);
  const [labelsAck, setLabelsAck] = useState(false);
  const [statuses, setStatuses] = useState<Record<string, RunStatus>>({});
  const [finished, setFinished] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  const recorded = useRef(false);
  const people = app.users.filter((user) => !user.deleted && user.kind !== "service");
  const sourceUser = people.find((user) => user.id === sourceId);
  const sourceGroup = app.groups.find((group) => group.id === sourceId);
  const template = app.tenant.mirrorTemplates.find((item) => item.id === templateId);
  const primary = people.find((user) => user.id === targets[0]);
  const labelsDown = app.connectors.some((connector) => connector.id === "labels" && connector.status === "error");

  const sourceAtoms = useMemo(() => {
    if (sourceKind === "template" && template) {
      return template.grants.map((grant, index) => ({
        key: `tpl-${index}`,
        object: grant.object,
        level: grant.role,
        scope: "Site" as Scope,
        via: `Template · ${template.name}`,
        siteId: null,
        siteName: grant.object,
      }));
    }
    if (sourceKind === "group" && sourceGroup) return atomsFromGroup(sourceGroup, app.sites);
    if (sourceUser) return atomsFromUser(sourceUser, app.groups, app.sites);
    return [];
  }, [sourceKind, template, sourceGroup, sourceUser, app.groups, app.sites]);

  const diff = useMemo(() => buildDiff(sourceAtoms, primary, mode, app.groups, app.sites), [sourceAtoms, primary, mode, app.groups, app.sites]);
  const visible = diff.filter((row) => (changeFilter === "all" || row.change === changeFilter) && `${row.object} ${row.siteName} ${row.via}`.toLowerCase().includes(query.trim().toLowerCase()));
  const included = diff.filter((row) => row.change !== "same" && !excluded.has(row.id));
  const counts = { added: count(diff, "added"), removed: count(diff, "removed"), same: count(diff, "same"), conflict: count(diff, "conflict") };
  const risks = useMemo(() => riskLines(included, app.sites, app.files, primary), [included, app.sites, app.files, primary]);
  const sourceLabel = sourceKind === "template" ? template?.name : sourceKind === "group" ? sourceGroup?.name : sourceUser?.displayName;

  useEffect(() => {
    if (step !== "run" || recorded.current) return;
    let cancelled = false;
    const rows = included;
    const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));
    (async () => {
      const next: Record<string, RunStatus> = Object.fromEntries(rows.map((row) => [row.id, "queued"]));
      if (when === "schedule" || dry) {
        rows.forEach((row) => { next[row.id] = "done"; });
        if (!cancelled) { setStatuses(next); setFinished(true); }
        return;
      }
      for (const row of rows) {
        if (cancelled) return;
        next[row.id] = "running";
        setStatuses({ ...next });
        await wait(160);
        const site = app.sites.find((item) => item.id === row.siteId);
        next[row.id] = row.sourceLevel === "Full control" && site?.sharing === "anyone" ? "failed" : "done";
        if (!cancelled) setStatuses({ ...next });
      }
      if (!cancelled) setFinished(true);
    })();
    return () => { cancelled = true; };
    // The copy starts once per visit to Run. included is read at the start of that visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  useEffect(() => {
    if (!finished || recorded.current || !sourceLabel) return;
    recorded.current = true;
    const failed = Object.values(statuses).filter((status) => status === "failed").length;
    const outcome = dry ? "Dry run" : when === "schedule" ? "Scheduled" : failed > 0 ? (failed === included.length ? "Failed" : "Partial") : "Succeeded";
    const id = `mr-${Date.now()}`;
    const event: AuditEvent = {
      id: `ev-${id}`,
      at: NOW,
      operation: dry ? "Previewed mirror" : "Mirrored access",
      category: "permission",
      actorId: app.actor.id,
      actorName: app.actor.displayName,
      objectName: sourceLabel,
      objectNote: targets.map((item) => people.find((user) => user.id === item)?.displayName ?? item).join(", "),
      siteId: null,
      siteName: "Tenant",
      detail: `${mode}. ${included.length} grants. ${justification || "No justification."} ${ticket ? `Ticket ${ticket}.` : ""}`,
    };
    setRunId(id);
    app.applyMirror({
      id,
      at: NOW,
      source: sourceLabel,
      targets: targets.map((item) => people.find((user) => user.id === item)?.displayName ?? item),
      mode: dry ? "dry-run" : mode === "mirror" ? "apply" : mode,
      outcome,
      grants: included.length - failed,
      actor: app.actor.displayName,
    }, event);
    app.notify({
      message: outcome === "Partial" ? "Mirror finished with items blocked." : outcome === "Scheduled" ? "Mirror scheduled." : outcome === "Dry run" ? "Dry run stored. Nothing was copied." : "Mirror finished.",
      variant: outcome === "Partial" || outcome === "Failed" ? "warning" : "success",
      actionLabel: "View",
      onAction: () => setTab("history"),
    });
  }, [finished, statuses, dry, when, sourceLabel, included.length, mode, justification, ticket, targets, people, app]);

  const go = (next: Step) => {
    if (next === "run") recorded.current = false;
    setFinished(false);
    setStep(next);
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-4">
      <PageHeader
        compact
        eyebrow="AccessCTRL"
        title="Mirror access"
        description="Copy permissions from a person, a group, or a saved template onto other people. Preview the difference first. Nothing is copied until you apply, and there is no separate clone step."
        crumbs={[{ label: "Access", to: "/access" }, { label: "Mirror" }]}
      />
      <Tabs
        tabs={[
          { id: "mirror", label: "Mirror access" },
          { id: "templates", label: "Templates", count: app.tenant.mirrorTemplates.length },
          { id: "history", label: "Run history", count: app.mirrorRuns.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "mirror" && (
        <div className="space-y-3">
          <div className="og-steps" role="tablist" aria-label="Mirror steps">
            {STEPS.map((item, index) => (
              <button key={item.id} type="button" role="tab" aria-current={step === item.id ? "step" : undefined} disabled={index > STEPS.findIndex((entry) => entry.id === step)} onClick={() => go(item.id)}>{item.label}</button>
            ))}
          </div>
          {step === "source" && (
            <section className="og-card space-y-4 p-4">
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Source type">
                {(["person", "group", "template"] as const).map((kind) => (
                  <button key={kind} type="button" className="og-btn og-btn-soft" aria-checked={sourceKind === kind} role="radio" onClick={() => { setSourceKind(kind); setSourceId(""); setTemplateId(""); }}>{kind === "person" ? "Person" : kind === "group" ? "Group" : "Template"}</button>
                ))}
              </div>
              {sourceKind === "template" ? (
                <label className="block text-sm">Saved template
                  <select className="og-input mt-1 w-full" value={templateId} onChange={(event) => setTemplateId(event.target.value)}>
                    <option value="">Choose a template</option>
                    {app.tenant.mirrorTemplates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
              ) : (
                <Picker
                  label={sourceKind === "person" ? "Source person" : "Source group"}
                  options={sourceKind === "person"
                    ? people.map((user) => ({ id: user.id, name: user.displayName, meta: `${user.email} · ${user.department || user.title}` }))
                    : app.groups.map((group) => ({ id: group.id, name: group.name, meta: `${group.type} · ${group.memberIds.length} members` }))}
                  selected={sourceId ? [sourceId] : []}
                  onToggle={(id) => setSourceId(id)}
                />
              )}
              <Picker
                label="Targets"
                multiple
                options={people.filter((user) => user.id !== sourceId).map((user) => ({ id: user.id, name: user.displayName, meta: `${user.email} · ${user.license} · ${user.kind}` }))}
                selected={targets}
                onToggle={(id) => setTargets((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])}
              />
              {sourceAtoms.length === 0 && (sourceId || templateId) && <EmptyState title="Nothing to copy" body="This source has no recorded group, site, library or file access." />}
              <div className="flex justify-end">
                <Button variant="primary" disabled={sourceAtoms.length === 0 || targets.length === 0} onClick={() => go("diff")}>Compare access</Button>
              </div>
            </section>
          )}
          {step === "diff" && (
            <section className="space-y-3">
              {labelsDown && !labelsAck && (
                <ErrorState title="Sensitivity labels could not be read" body="The labels connector timed out. The preview uses the last permission crawl, without fresh labels." onRetry={() => setLabelsAck(true)} />
              )}
              <div className="flex flex-wrap items-center gap-2">
                <span className="og-legend" aria-label="Change legend">
                  <Legend change="added" />
                  <Legend change="removed" />
                  <Legend change="same" />
                  <Legend change="conflict" />
                </span>
                <span className="text-xs text-muted">{counts.added} added · {counts.removed} removed · {counts.same} same · {counts.conflict} conflicting · compared with {primary?.displayName}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <select className="og-input h-8" aria-label="Change filter" value={changeFilter} onChange={(event) => setChangeFilter(event.target.value as "all" | Change)}>
                  <option value="all">All changes</option>
                  <option value="added">Added</option>
                  <option value="removed">Removed</option>
                  <option value="same">Same</option>
                  <option value="conflict">Conflicting</option>
                </select>
                <input className="og-input h-8 min-w-[200px] flex-1" placeholder="Search groups, sites, libraries or files" value={query} onChange={(event) => setQuery(event.target.value)} />
              </div>
              {visible.length === 0 ? <EmptyState title="No rows in this filter" body="Clear the search or choose another change." /> : (
                <div className="og-card overflow-hidden">
                  <div className="og-table-scroll">
                    <table className="og-table">
                      <thead>
                        <tr>
                          <th>Object</th>
                          <th>Source</th>
                          <th>{primary?.displayName ?? "Target"}</th>
                          <th>Change</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visible.map((row) => (
                          <FragmentRow key={row.id} row={row} open={openRow === row.id} onToggle={() => setOpenRow((current) => current === row.id ? null : row.id)} />
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              <div className="flex justify-between">
                <Button onClick={() => go("source")}>Back</Button>
                <Button variant="primary" onClick={() => go("scope")}>Choose what to copy</Button>
              </div>
            </section>
          )}
          {step === "scope" && (
            <section className="og-card space-y-3 p-4">
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Copy mode">
                {(["mirror", "add-only", "replace"] as const).map((item) => (
                  <button key={item} type="button" role="radio" aria-checked={mode === item} className={mode === item ? "og-btn og-btn-primary" : "og-btn og-btn-soft"} onClick={() => setMode(item)}>
                    {item === "mirror" ? "Mirror" : item === "add-only" ? "Add-only" : "Replace"}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted">{mode === "mirror" ? "The target ends up with the source access. Missing grants are added and extras are removed." : mode === "add-only" ? "Only grants the target does not already have are copied. Nothing is removed." : "The target's current access is removed, then the source access is added."}</p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setExcluded(new Set())}>Include all changes</Button>
                <Button onClick={() => setExcluded(new Set(diff.filter((row) => row.change !== "same").map((row) => row.id)))}>Exclude all changes</Button>
              </div>
              <ul className="max-h-72 space-y-1 overflow-auto">
                {diff.filter((row) => row.change !== "same").map((row) => (
                  <li key={row.id}>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={!excluded.has(row.id)} onChange={() => setExcluded((current) => {
                        const next = new Set(current);
                        if (next.has(row.id)) next.delete(row.id); else next.add(row.id);
                        return next;
                      })} />
                      <ChangeMark change={row.change} />
                      <span className="min-w-0 flex-1 truncate">{row.object}</span>
                      <span className="text-xs text-muted">{row.sourceLevel ?? "—"} → {row.targetLevel ?? "—"}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted">{included.length} items will be copied. Same items are left as they are.</p>
              <div className="flex justify-between">
                <Button onClick={() => go("diff")}>Back</Button>
                <Button variant="primary" disabled={included.length === 0} onClick={() => go("risk")}>Review risk</Button>
              </div>
            </section>
          )}
          {step === "risk" && (
            <section className="space-y-3">
              {risks.length === 0 ? <Callout tone="good" title="No extra risk in this selection">The grants are internal, and none raise the target to an owner role they do not already hold.</Callout> : risks.map((risk) => (
                <Callout key={risk.title} tone={risk.tone} title={risk.title}>{risk.body}</Callout>
              ))}
              <div className="flex justify-between">
                <Button onClick={() => go("scope")}>Back</Button>
                <Button variant="primary" onClick={() => go("confirm")}>Review and confirm</Button>
              </div>
            </section>
          )}
          {step === "confirm" && (
            <section className="og-card space-y-3 p-4">
              <h2 className="text-sm font-semibold">Summary</h2>
              <p className="text-sm">{mode === "mirror" ? "Mirror" : mode === "add-only" ? "Add-only" : "Replace"} {included.length} grants from {sourceLabel} onto {targets.length} {targets.length === 1 ? "person" : "people"}{dry ? ". Dry run: copy nothing." : "."}</p>
              <ul className="text-sm text-muted">{targets.map((id) => <li key={id}>{people.find((user) => user.id === id)?.displayName}</li>)}</ul>
              <label className="block text-sm">Justification <span className="text-muted">(optional)</span>
                <textarea className="og-input mt-1 h-20 w-full py-2" value={justification} onChange={(event) => setJustification(event.target.value)} />
              </label>
              <label className="block text-sm">Ticket <span className="text-muted">(optional)</span>
                <input className="og-input mt-1 w-full" value={ticket} onChange={(event) => setTicket(event.target.value)} placeholder="INC-10442" />
              </label>
              <fieldset className="flex flex-wrap gap-3 text-sm">
                <legend className="sr-only">When to run</legend>
                <label className="flex items-center gap-2"><input type="radio" name="when" checked={when === "now"} onChange={() => setWhen("now")} /> Run now</label>
                <label className="flex items-center gap-2"><input type="radio" name="when" checked={when === "schedule"} onChange={() => setWhen("schedule")} /> Schedule</label>
                {when === "schedule" && <input className="og-input h-8" type="datetime-local" value={scheduleAt} onChange={(event) => setScheduleAt(event.target.value)} aria-label="Schedule time" />}
              </fieldset>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={dry} onChange={(event) => setDry(event.target.checked)} /> Dry run only. Record the preview and copy nothing.</label>
              <div className="flex justify-between">
                <Button onClick={() => go("risk")}>Back</Button>
                <Button variant="primary" disabled={!app.can("danger")} title={blockedReason(app.can("danger"))} onClick={() => go("run")}>{dry ? "Save dry run" : when === "schedule" ? "Schedule mirror" : "Apply"}</Button>
              </div>
            </section>
          )}
          {step === "run" && (
            <section className="og-card space-y-3 p-4" aria-live="polite">
              <h2 className="text-sm font-semibold">{finished ? "Mirror result" : "Copying access"}</h2>
              <div className="h-1.5 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={included.length} aria-valuenow={Object.values(statuses).filter((status) => status === "done" || status === "failed").length}>
                <div className="h-full bg-[var(--brand-btn)]" style={{ width: `${included.length === 0 ? 0 : (Object.values(statuses).filter((status) => status === "done" || status === "failed").length / included.length) * 100}%` }} />
              </div>
              <ul className="max-h-64 space-y-1 overflow-auto text-sm">
                {included.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">{row.object}</span>
                    <Badge tone={statuses[row.id] === "failed" ? "bad" : statuses[row.id] === "done" ? "good" : "neutral"}>{statuses[row.id] === "failed" ? "Blocked by sharing policy" : statuses[row.id] ?? "queued"}</Badge>
                  </li>
                ))}
              </ul>
              {finished && (
                <>
                  <Callout tone={Object.values(statuses).includes("failed") ? "warn" : "good"} title={Object.values(statuses).includes("failed") ? "Finished with items not copied" : dry ? "Dry run stored" : when === "schedule" ? `Scheduled for ${scheduleAt.replace("T", " ")}` : "Copy completed"}>
                    {Object.values(statuses).filter((status) => status === "done").length} copied, {Object.values(statuses).filter((status) => status === "failed").length} blocked. The run is in tenant history and on Trail.
                  </Callout>
                  <div className="flex flex-wrap gap-2">
                    {runId && !dry && when === "now" && <Button onClick={() => { app.undoMirror(runId); app.notify({ message: "Mirror rolled back.", variant: "info", actionLabel: "View Trail", onAction: () => undefined }); }}>Undo</Button>}
                    <Link className="og-btn og-btn-soft" to="/access/trail">Open Trail</Link>
                    <Button variant="primary" onClick={() => { recorded.current = false; setFinished(false); setStatuses({}); setRunId(null); setStep("source"); }}>New mirror</Button>
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      )}
      {tab === "templates" && (
        <div className="grid gap-3 md:grid-cols-2">
          {app.tenant.mirrorTemplates.length === 0 ? <EmptyState title="No templates" body="Templates are saved access profiles. This tenant has none yet." /> : app.tenant.mirrorTemplates.map((item) => (
            <article key={item.id} className="og-card p-4">
              <h2 className="font-semibold">{item.name}</h2>
              <p className="mt-1 text-sm text-muted">{item.description}</p>
              <ul className="mt-2 text-sm">{item.grants.map((grant) => <li key={grant.object}>{grant.object}</li>)}</ul>
              <div className="mt-2 text-xs text-muted">Source {item.source} · Updated {formatWhen(item.updated, false)}</div>
              <Button className="mt-3" onClick={() => { setSourceKind("template"); setTemplateId(item.id); setSourceId(""); setTab("mirror"); setStep("source"); }}>Use template</Button>
            </article>
          ))}
        </div>
      )}
      {tab === "history" && (
        <div className="space-y-3">
          <Callout tone="info" title="Stored for the tenant">Every admin sees the same run history. It is not kept in this browser only.</Callout>
          {app.mirrorRuns.length === 0 ? <EmptyState title="No mirror jobs yet" body="Apply a copy or save a dry run and it will show here." /> : (
            <DataTable
              rows={app.mirrorRuns}
              noun="runs"
              rowKey={(run) => run.id}
              columns={[
                { id: "at", header: "When", sort: (run) => run.at, cell: (run) => formatWhen(run.at) },
                { id: "source", header: "Source", sort: (run) => run.source, cell: (run) => run.source },
                { id: "targets", header: "Targets", cell: (run) => run.targets.join(", ") },
                { id: "mode", header: "Mode", cell: (run) => run.mode === "dry-run" ? "Dry run" : run.mode === "add-only" ? "Add-only" : run.mode === "replace" ? "Replace" : "Mirror" },
                { id: "outcome", header: "Status", sort: (run) => run.outcome, cell: (run) => <Badge tone={run.outcome === "Succeeded" ? "good" : run.outcome === "Partial" || run.outcome === "Scheduled" ? "warn" : run.outcome === "Failed" ? "bad" : "neutral"}>{run.outcome}</Badge> },
                { id: "actor", header: "By", cell: (run) => run.actor },
              ]}
            />
          )}
        </div>
      )}
    </div>
  );
}

function Legend({ change }: { change: Change }) {
  return <span className="inline-flex items-center gap-1"><ChangeMark change={change} />{CHANGE_LABEL[change]}</span>;
}

function ChangeMark({ change }: { change: Change }) {
  const Icon = change === "added" ? PlusIcon : change === "removed" ? MinusIcon : change === "conflict" ? ExclamationTriangleIcon : CheckIcon;
  const color = change === "added" ? "var(--good)" : change === "removed" ? "var(--bad)" : change === "conflict" ? "var(--warn)" : "var(--muted)";
  return <Icon width={14} height={14} aria-hidden style={{ color }} />;
}

function FragmentRow({ row, open, onToggle }: { row: DiffRow; open: boolean; onToggle: () => void }) {
  return (
    <>
      <tr className={`og-diff-${row.change}`}>
        <td>
          <button type="button" className="og-name-link" aria-expanded={open} onClick={onToggle}>{row.object}</button>
          <div className="text-[11px] text-muted">{row.scope}</div>
        </td>
        <td>{row.sourceLevel ?? "—"}</td>
        <td>{row.targetLevel ?? "—"}</td>
        <td><span className="inline-flex items-center gap-1"><ChangeMark change={row.change} />{CHANGE_LABEL[row.change]}</span></td>
      </tr>
      {open && (
        <tr className={`og-diff-${row.change}`}>
          <td colSpan={4} className="text-xs text-muted">Inheritance: {row.via}. {row.siteName ? `Location ${row.siteName}.` : ""}</td>
        </tr>
      )}
    </>
  );
}

function Picker({ label, options, selected, onToggle, multiple = false }: { label: string; options: { id: string; name: string; meta: string }[]; selected: string[]; onToggle: (id: string) => void; multiple?: boolean }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const matches = options.filter((option) => `${option.name} ${option.meta}`.toLowerCase().includes(text.trim().toLowerCase())).slice(0, 8);
  return (
    <div className="og-picker">
      <label className="block text-sm">{label}
        <input
          className="og-input mt-1 w-full"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${label}-list`}
          placeholder={multiple ? "Search people to receive this access" : "Search by name or email"}
          value={text}
          onFocus={() => setOpen(true)}
          onChange={(event) => { setText(event.target.value); setOpen(true); setActive(0); }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") { event.preventDefault(); setActive((value) => Math.min(matches.length - 1, value + 1)); }
            if (event.key === "ArrowUp") { event.preventDefault(); setActive((value) => Math.max(0, value - 1)); }
            if (event.key === "Enter" && matches[active]) { event.preventDefault(); onToggle(matches[active].id); if (!multiple) { setText(matches[active].name); setOpen(false); } }
            if (event.key === "Escape") setOpen(false);
          }}
        />
      </label>
      {selected.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {selected.map((id) => {
            const option = options.find((item) => item.id === id);
            return option ? <button key={id} type="button" className="rounded-full bg-sunken px-2 py-0.5 text-xs" onClick={() => onToggle(id)}>{option.name} ×</button> : null;
          })}
        </div>
      )}
      {open && matches.length > 0 && (
        <div className="og-picker-list" id={`${label}-list`} role="listbox">
          {matches.map((option, index) => (
            <button key={option.id} type="button" role="option" aria-selected={selected.includes(option.id)} data-active={index === active ? "true" : "false"} onMouseEnter={() => setActive(index)} onClick={() => { onToggle(option.id); if (!multiple) { setText(option.name); setOpen(false); } }}>
              <span className="og-avatar-sm" aria-hidden>{initials(option.name)}</span>
              <span className="min-w-0"><span className="block truncate text-sm font-semibold">{option.name}</span><span className="block truncate text-xs text-muted">{option.meta}</span></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function atomsFromUser(user: User, groups: Group[], sites: Site[]): Atom[] {
  const rows: Atom[] = user.groupIds.map((id) => {
    const group = groups.find((item) => item.id === id);
    return { key: `group-${id}`, object: group?.name ?? id, level: group?.team ? "Member" : "Member", scope: group?.team ? "Team" : "Group", via: "Direct membership", siteId: null, siteName: group?.name ?? "" };
  });
  for (const grant of user.lens) rows.push(...atomsFromGrant(grant, sites));
  return rows;
}

function atomsFromGroup(group: Group, sites: Site[]): Atom[] {
  return sites.flatMap((site) => site.permissions.filter((permission) => permission.name === group.name).map((permission) => ({
    key: `${site.id}-${permission.id}`,
    object: site.name,
    level: permission.role,
    scope: site.kind === "team" ? "Team" as Scope : "Site" as Scope,
    via: permission.via,
    siteId: site.id,
    siteName: site.name,
  })));
}

function atomsFromGrant(grant: LensGrant, sites: Site[]): Atom[] {
  const site = sites.find((item) => item.id === grant.siteId);
  const scope: Scope = site?.kind === "team" ? "Team" : site?.kind === "onedrive" ? "Library" : "Site";
  const rows: Atom[] = [{ key: `site-${grant.siteId}-${grant.role}`, object: grant.siteName, level: grant.role, scope, via: grant.via, siteId: grant.siteId, siteName: grant.siteName }];
  for (const unique of grant.unique) {
    rows.push({ key: `file-${grant.siteId}-${unique.object}`, object: unique.object, level: unique.permission, scope: unique.object.includes(".") ? "File" : "Library", via: `${grant.via} → ${grant.siteName}`, siteId: grant.siteId, siteName: grant.siteName });
  }
  return rows;
}

function buildDiff(source: Atom[], target: User | undefined, mode: Mode, groups: Group[], sites: Site[]): DiffRow[] {
  const targetAtoms = target ? atomsFromUser(target, groups, sites) : [];
  const byName = new Map(targetAtoms.map((atom) => [atom.object.toLowerCase(), atom]));
  const seen = new Set<string>();
  const rows: DiffRow[] = source.map((atom) => {
    seen.add(atom.object.toLowerCase());
    const other = byName.get(atom.object.toLowerCase());
    const change: Change = !other ? "added" : other.level === atom.level ? "same" : "conflict";
    return { id: atom.key, object: atom.object, scope: atom.scope, sourceLevel: atom.level, targetLevel: other?.level ?? null, change, via: atom.via, siteId: atom.siteId, siteName: atom.siteName };
  });
  if (mode !== "add-only") {
    for (const atom of targetAtoms) {
      if (seen.has(atom.object.toLowerCase())) continue;
      rows.push({ id: `drop-${atom.key}`, object: atom.object, scope: atom.scope, sourceLevel: null, targetLevel: atom.level, change: "removed", via: atom.via, siteId: atom.siteId, siteName: atom.siteName });
    }
  }
  return rows;
}

function count(rows: DiffRow[], change: Change) {
  return rows.filter((row) => row.change === change).length;
}

function riskLines(rows: DiffRow[], sites: Site[], files: { siteId: string; sensitivity: string; name: string }[], target: User | undefined) {
  const lines: { title: string; body: string; tone: "warn" | "bad" | "info" }[] = [];
  const external = rows.filter((row) => sites.find((site) => site.id === row.siteId)?.sharing === "anyone" || sites.find((site) => site.id === row.siteId)?.sharing === "new-guests");
  if (external.length) lines.push({ tone: "bad", title: `${external.length} external or broadly shared locations`, body: external.map((row) => row.object).join(", ") });
  const sensitive = rows.filter((row) => files.some((file) => file.siteId === row.siteId && (file.sensitivity === "Highly confidential" || file.sensitivity === "Confidential")));
  if (sensitive.length) lines.push({ tone: "warn", title: "Confidential files sit under this access", body: "The copy includes sites that hold confidential or highly confidential files." });
  const owners = rows.filter((row) => row.sourceLevel === "Full control" || row.sourceLevel === "Owner");
  if (owners.length) lines.push({ tone: "warn", title: "Owner or full-control roles", body: `${owners.map((row) => row.object).join(", ")} would give ${target?.displayName ?? "the target"} control they may not hold today.` });
  if (target && !target.licensed && rows.some((row) => row.sourceLevel === "Edit" || row.sourceLevel === "Full control")) {
    lines.push({ tone: "info", title: "Licence", body: `${target.displayName} is unlicensed (${target.license}). Edit and full control on a team site usually need a Microsoft 365 licence.` });
  }
  if (target?.kind === "guest") lines.push({ tone: "warn", title: "Target is a guest", body: "Guest access should stay on the smallest site or library, not a whole team." });
  return lines;
}
