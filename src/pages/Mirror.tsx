import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { NOW } from "@/data/metrics";
import { formatWhen } from "@/lib/format";
import { blockedReason } from "@/components/shell";
import { Badge, Button, Callout, ConfirmDialog, DataTable, PageHeader, PageSkeleton, Tabs, useViewLoad } from "@/components/kit";

export function MirrorPage() {
  const app = useApp();
  const [params] = useSearchParams();
  const loading = useViewLoad(app.tenantId);
  const [tab, setTab] = useState("mirror");
  const [step, setStep] = useState<"configure" | "preview" | "apply">("configure");
  const [source, setSource] = useState(params.get("source") ?? "");
  const [templateId, setTemplateId] = useState("");
  const [targets, setTargets] = useState<string[]>([]);
  const [dry, setDry] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const people = app.users.filter((user) => !user.deleted && user.kind !== "service");
  const sourceUser = people.find((user) => user.id === source);
  const template = app.tenant.mirrorTemplates.find((item) => item.id === templateId);
  const grants = useMemo(() => {
    if (template) return template.grants.map((grant) => ({ object: grant.object, role: grant.role }));
    if (sourceUser) return sourceUser.lens.map((grant) => ({ object: `${grant.siteName} · ${grant.role}`, role: grant.role }));
    return [];
  }, [template, sourceUser]);
  if (loading) return <PageSkeleton />;
  const apply = () => {
    const names = targets.map((id) => people.find((user) => user.id === id)?.displayName ?? id);
    app.applyMirror({
      id: `mr-${Date.now()}`,
      at: NOW,
      source: template?.name ?? sourceUser?.displayName ?? "Source",
      targets: names,
      mode: dry ? "dry-run" : "apply",
      outcome: dry ? "Dry run" : "Succeeded",
      grants: grants.length,
      actor: app.actor.displayName,
    });
    app.notify(dry ? "Dry run stored for the tenant." : "Permissions copied. The run is stored for the tenant.");
    setStep("configure");
    setTab("history");
  };
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AccessCTRL"
        title="Mirror access"
        description="Copy permissions from a person or a saved template to other people. Nothing is copied until you apply. There is no separate clone step."
        crumbs={[{ label: "Access", to: "/access" }, { label: "Mirror" }]}
      />
      <Tabs tabs={[{ id: "mirror", label: "Mirror access" }, { id: "templates", label: "Templates", count: app.tenant.mirrorTemplates.length }, { id: "history", label: "Run history", count: app.mirrorRuns.length }]} value={tab} onChange={setTab} />
      {tab === "mirror" && (
        <div className="space-y-4">
          <ol className="flex flex-wrap gap-2 text-sm">
            {(["configure", "preview", "apply"] as const).map((item, index) => (
              <li key={item} className={step === item ? "font-semibold text-ink" : "text-muted"}>{index + 1}. {item[0].toUpperCase() + item.slice(1)}</li>
            ))}
          </ol>
          {step === "configure" && (
            <section className="og-card space-y-4 p-4">
              <label className="block text-sm">Source person
                <select className="og-input mt-1 w-full" value={source} onChange={(event) => { setSource(event.target.value); setTemplateId(""); }}>
                  <option value="">Choose a person</option>
                  {people.slice(0, 60).map((user) => <option key={user.id} value={user.id}>{user.displayName} · {user.email}</option>)}
                </select>
              </label>
              <label className="block text-sm">Or a saved template
                <select className="og-input mt-1 w-full" value={templateId} onChange={(event) => { setTemplateId(event.target.value); setSource(""); }}>
                  <option value="">Choose a template</option>
                  {app.tenant.mirrorTemplates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <fieldset>
                <legend className="text-sm">People who should receive this access</legend>
                <div className="mt-2 grid max-h-48 gap-1 overflow-auto sm:grid-cols-2">
                  {people.filter((user) => user.id !== source).slice(0, 24).map((user) => (
                    <label key={user.id} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={targets.includes(user.id)} onChange={() => setTargets((current) => current.includes(user.id) ? current.filter((id) => id !== user.id) : [...current, user.id])} />
                      {user.displayName}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={dry} onChange={(event) => setDry(event.target.checked)} /> Dry run only. Record the preview and copy nothing.</label>
              <Button variant="primary" disabled={grants.length === 0 || targets.length === 0} onClick={() => setStep("preview")}>Preview access</Button>
            </section>
          )}
          {step === "preview" && (
            <section className="og-card p-4">
              <h2 className="text-sm font-semibold">{grants.length} grants to {targets.length} {targets.length === 1 ? "person" : "people"}</h2>
              <ul className="mt-3 space-y-1 text-sm">{grants.map((grant) => <li key={grant.object}>{grant.object}</li>)}</ul>
              <div className="mt-4 flex gap-2">
                <Button onClick={() => setStep("configure")}>Back</Button>
                <Button variant="primary" onClick={() => setStep("apply")}>Continue</Button>
              </div>
            </section>
          )}
          {step === "apply" && (
            <section className="og-card p-4">
              <Callout tone="warn" title={dry ? "This dry run changes nothing" : "Applying copies access"}>
                {dry ? "The outcome is stored with the tenant run history so every admin sees it." : `This copies ${grants.length} grants onto the people you chose.`}
              </Callout>
              <div className="mt-4 flex gap-2">
                <Button onClick={() => setStep("preview")}>Back</Button>
                <Button variant="primary" disabled={!app.can("danger")} title={blockedReason(app.can("danger"))} onClick={() => setConfirm(true)}>{dry ? "Save dry run" : "Apply"}</Button>
              </div>
            </section>
          )}
        </div>
      )}
      {tab === "templates" && (
        <div className="grid gap-3 md:grid-cols-2">
          {app.tenant.mirrorTemplates.map((item) => (
            <article key={item.id} className="og-card p-4">
              <h2 className="font-semibold">{item.name}</h2>
              <p className="mt-1 text-sm text-muted">{item.description}</p>
              <ul className="mt-2 text-sm">{item.grants.map((grant) => <li key={grant.object}>{grant.object}</li>)}</ul>
              <div className="mt-2 text-xs text-muted">Updated {formatWhen(item.updated, false)}</div>
              <Button className="mt-3" onClick={() => { setTemplateId(item.id); setSource(""); setTab("mirror"); setStep("configure"); }}>Use template</Button>
            </article>
          ))}
        </div>
      )}
      {tab === "history" && (
        <div className="space-y-3">
          <Callout tone="info" title="Stored for the tenant">Every admin sees the same run history. It is not kept in this browser only.</Callout>
          <DataTable
            rows={app.mirrorRuns}
            noun="runs"
            rowKey={(run) => run.id}
            columns={[
              { id: "at", header: "When", cell: (run) => formatWhen(run.at) },
              { id: "source", header: "Source", cell: (run) => run.source },
              { id: "targets", header: "Targets", cell: (run) => run.targets.join(", ") },
              { id: "mode", header: "Mode", cell: (run) => <Badge tone={run.mode === "apply" ? "brand" : "neutral"}>{run.outcome}</Badge> },
              { id: "actor", header: "By", cell: (run) => run.actor },
            ]}
          />
        </div>
      )}
      <ConfirmDialog open={confirm} title={dry ? "Save dry run" : "Apply mirrored access"} body="The run is written to the tenant history." confirmLabel={dry ? "Save dry run" : "Apply"} requireText="APPLY" onClose={() => setConfirm(false)} onConfirm={apply} />
    </div>
  );
}
