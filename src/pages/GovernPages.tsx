import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { formatWhen } from "@/lib/format";
import { blockedReason } from "@/components/shell";
import { Badge, Button, Callout, ConfirmDialog, DataTable, Dialog, EmptyState, PageHeader, PageSkeleton, useViewLoad } from "@/components/kit";

export function ReviewsPage() {
  const app = useApp();
  const navigate = useNavigate();
  const loading = useViewLoad(app.tenantId);
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Govern" title="Access reviews" description="Campaigns for guests, unique permissions and ownerless sites. Decisions stay on the campaign. A scheduled campaign explains that it has not started." crumbs={[{ label: "Govern" }, { label: "Access reviews" }]} />
      <div className="grid gap-3 md:grid-cols-2">
        {app.campaigns.map((campaign) => {
          const pending = campaign.items.filter((item) => item.decision === "pending").length;
          return (
            <button key={campaign.id} className="og-card p-4 text-left" onClick={() => navigate(`/govern/reviews/${campaign.id}`)}>
              <div className="flex items-center gap-2"><h2 className="font-semibold">{campaign.name}</h2><Badge tone={campaign.status === "completed" ? "good" : campaign.status === "scheduled" ? "neutral" : "warn"}>{campaign.status}</Badge></div>
              <p className="mt-1 text-sm text-muted">{campaign.scope} · {campaign.cadence}</p>
              <p className="mt-2 text-sm tabular">{campaign.items.length - pending} of {campaign.items.length} decided · due {formatWhen(campaign.due, false)}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ReviewDetailPage() {
  const { id } = useParams();
  const app = useApp();
  const campaign = app.campaigns.find((item) => item.id === id);
  const loading = useViewLoad(id ?? "missing");
  if (loading) return <PageSkeleton />;
  if (!campaign) return <EmptyState title="Campaign not found" body="It may belong to the other tenant." action={<Link className="text-sm text-brand" to="/govern/reviews">Back to reviews</Link>} />;
  const locked = campaign.status === "scheduled" || campaign.status === "completed" || !app.can("review");
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Govern / Access reviews" title={campaign.name} description={`${campaign.scope}. Owner ${campaign.owner}. Due ${formatWhen(campaign.due)}.`} crumbs={[{ label: "Access reviews", to: "/govern/reviews" }, { label: campaign.name }]} />
      {campaign.status === "scheduled" && <Callout tone="info" title="This campaign has not started">Reviewers are notified on the start date. Decisions stay closed until then, so the list is not a blank screen and it is not editable by mistake.</Callout>}
      <DataTable
        rows={campaign.items}
        noun="items"
        rowKey={(item) => item.id}
        columns={[
          { id: "subject", header: "Subject", cell: (item) => item.subject },
          { id: "type", header: "Type", cell: (item) => item.type },
          { id: "risk", header: "Risk", cell: (item) => <Badge tone={item.risk === "High" ? "bad" : item.risk === "Medium" ? "warn" : "good"}>{item.risk}</Badge> },
          { id: "decision", header: "Decision", cell: (item) => item.decision },
          { id: "act", header: "", cell: (item) => item.decision === "pending" && !locked ? (
            <span className="flex gap-1">
              <Button onClick={(event) => { event.stopPropagation(); app.decideReview(campaign.id, item.id, "approve"); app.notify("Access kept."); }}>Keep</Button>
              <Button variant="danger" onClick={(event) => { event.stopPropagation(); app.decideReview(campaign.id, item.id, "revoke"); app.notify("Marked to revoke."); }}>Revoke</Button>
            </span>
          ) : <span className="text-xs text-muted">{item.note}</span> },
        ]}
      />
    </div>
  );
}

export function ProvisioningPage() {
  const app = useApp();
  const loading = useViewLoad(app.tenantId);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Govern" title="Provisioning" description="Templates describe what a new workspace includes and who must approve it. Requests move from pending to approved, provisioned or rejected." crumbs={[{ label: "Govern" }, { label: "Provisioning" }]} actions={<Button variant="primary" disabled={!app.can("provision")} title={blockedReason(app.can("provision"))} onClick={() => setOpen(true)}>New request</Button>} />
      <div className="grid gap-3 lg:grid-cols-3">
        {app.tenant.provTemplates.map((template) => (
          <article key={template.id} className="og-card p-4">
            <h2 className="font-semibold">{template.name}</h2>
            <p className="mt-1 text-sm text-muted">{template.description}</p>
            <ul className="mt-2 text-sm">{template.includes.map((item) => <li key={item}>{item}</li>)}</ul>
            <p className="mt-2 text-xs text-muted">Approval: {template.approval}. Used {template.used} times. Label {template.sensitivity}.</p>
          </article>
        ))}
      </div>
      <DataTable
        rows={app.requests}
        noun="requests"
        rowKey={(request) => request.id}
        columns={[
          { id: "name", header: "Request", cell: (request) => <div><div className="font-medium">{request.name}</div><div className="text-xs text-muted">{request.templateName} · {request.justification}</div></div> },
          { id: "who", header: "Requester", cell: (request) => request.requester },
          { id: "status", header: "Status", cell: (request) => <Badge tone={request.status === "rejected" ? "bad" : request.status === "pending" ? "warn" : "good"}>{request.status}</Badge> },
          { id: "when", header: "Submitted", cell: (request) => formatWhen(request.submitted, false) },
          { id: "act", header: "", cell: (request) => request.status === "pending" ? (
            <span className="flex gap-1">
              <Button disabled={!app.can("provision")} title={blockedReason(app.can("provision"))} onClick={(event) => { event.stopPropagation(); setConfirm(request.id); }}>Approve</Button>
              <Button variant="danger" disabled={!app.can("provision")} onClick={(event) => { event.stopPropagation(); app.setRequestStatus(request.id, "rejected"); app.notify("Request rejected."); }}>Reject</Button>
            </span>
          ) : null },
        ]}
      />
      <Dialog open={open} title="Request a workspace" onClose={() => setOpen(false)}>
        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); app.notify("Request submitted for approval."); setOpen(false); }}>
          <label className="block text-sm">Name<input className="og-input mt-1 w-full" required placeholder="Matter or team name" /></label>
          <label className="block text-sm">Template
            <select className="og-input mt-1 w-full">{app.tenant.provTemplates.map((template) => <option key={template.id}>{template.name}</option>)}</select>
          </label>
          <label className="block text-sm">Why<textarea className="og-input mt-1 h-20 w-full py-2" required /></label>
          <div className="flex justify-end"><Button variant="primary" type="submit">Submit</Button></div>
        </form>
      </Dialog>
      <ConfirmDialog open={Boolean(confirm)} title="Approve request" body="Approval records the decision. Provisioning in this demo does not create a SharePoint site." confirmLabel="Approve" requireText="APPROVE" onClose={() => setConfirm(null)} onConfirm={() => { if (confirm) app.setRequestStatus(confirm, "approved"); app.notify("Request approved."); }} />
    </div>
  );
}

export function LifecyclePage() {
  const app = useApp();
  const loading = useViewLoad(app.tenantId);
  const [ownerFor, setOwnerFor] = useState<string | null>(null);
  const [person, setPerson] = useState("");
  if (loading) return <PageSkeleton />;
  const sites = app.sites.filter((site) => site.kind !== "onedrive" && (!site.lifecycle.ownerId || (site.lifecycle.reviewDue && site.lifecycle.reviewDue < "2026-12-07")));
  const groups = app.groups.filter((group) => group.ownerIds.length === 0);
  const rows = [
    ...sites.map((site) => ({ id: site.id, kind: "Site" as const, name: site.name, issue: !site.lifecycle.ownerId ? "No owner" : "Review overdue", due: site.lifecycle.reviewDue ? formatWhen(site.lifecycle.reviewDue, false) : "Now", href: `/access/sites/${site.id}` })),
    ...groups.map((group) => ({ id: group.id, kind: "Group" as const, name: group.name, issue: "No owner", due: "Now", href: `/access/groups/${group.id}` })),
  ];
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Govern" title="Lifecycle and ownership" description="Sites and groups that have no owner, or a workspace review that is already due. Assigning an owner removes the finding and updates the governance score." crumbs={[{ label: "Govern" }, { label: "Lifecycle" }]} />
      <DataTable
        rows={rows}
        noun="findings"
        rowKey={(row) => `${row.kind}-${row.id}`}
        columns={[
          { id: "name", header: "Object", cell: (row) => <Link className="font-medium text-brand" to={row.href}>{row.name}</Link> },
          { id: "kind", header: "Type", cell: (row) => row.kind },
          { id: "issue", header: "Issue", cell: (row) => <Badge tone="bad">{row.issue}</Badge> },
          { id: "due", header: "Due", cell: (row) => row.due },
          { id: "act", header: "", cell: (row) => row.kind === "Site" && row.issue === "No owner" ? <Button disabled={!app.can("danger")} title={blockedReason(app.can("danger"))} onClick={(event) => { event.stopPropagation(); setOwnerFor(row.id); setPerson(app.actor.id); }}>Assign owner</Button> : null },
        ]}
      />
      <Dialog open={Boolean(ownerFor)} title="Assign an owner" onClose={() => setOwnerFor(null)}>
        <select className="og-input w-full" value={person} onChange={(event) => setPerson(event.target.value)}>
          {app.users.filter((user) => user.kind === "member" && !user.deleted).slice(0, 40).map((user) => <option key={user.id} value={user.id}>{user.displayName}</option>)}
        </select>
        <div className="mt-3 flex justify-end"><Button variant="primary" onClick={() => { if (ownerFor) { app.assignOwner(ownerFor, person); app.notify("Owner assigned."); setOwnerFor(null); } }}>Assign</Button></div>
      </Dialog>
    </div>
  );
}

export function AlertsPage() {
  const app = useApp();
  const loading = useViewLoad(app.tenantId);
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Govern" title="Alerts" description="Rules and the inbox. Channels are the email and Teams settings on the Settings page." crumbs={[{ label: "Govern" }, { label: "Alerts" }]} actions={<Link className="text-sm font-medium text-brand" to="/settings">Notification settings</Link>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Rules</h2>
          {app.alertRules.map((rule) => (
            <article key={rule.id} className="og-card p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="font-medium">{rule.name}</div>
                <Badge tone={rule.severity === "Critical" ? "bad" : rule.severity === "High" ? "warn" : "neutral"}>{rule.severity}</Badge>
              </div>
              <p className="mt-1 text-sm text-muted">{rule.description}</p>
              <p className="text-xs text-muted">{rule.channel} · {app.notifications.email ? "Email on" : "Email off"} · {app.notifications.teams ? "Teams on" : "Teams off"}</p>
              <Button className="mt-2" disabled={!app.can("mutate")} title={blockedReason(app.can("mutate"))} onClick={() => app.toggleRule(rule.id)}>{rule.enabled ? "Disable" : "Enable"}</Button>
            </article>
          ))}
        </section>
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Inbox</h2>
          {app.alerts.map((alert) => (
            <article key={alert.id} className="og-card p-3">
              <div className="flex items-center justify-between"><div className="font-medium">{alert.title}</div><Badge tone={alert.acknowledged ? "neutral" : "warn"}>{alert.acknowledged ? "Acknowledged" : alert.severity}</Badge></div>
              <p className="mt-1 text-sm text-muted">{alert.detail}</p>
              <div className="mt-2 flex gap-2">
                <Link className="text-sm text-brand" to={alert.href}>Open</Link>
                {!alert.acknowledged && <Button onClick={() => app.ackAlert(alert.id)}>Acknowledge</Button>}
              </div>
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}

export function RolesPage() {
  const app = useApp();
  const loading = useViewLoad(app.tenantId);
  if (loading) return <PageSkeleton />;
  const matrix = [
    ["View directories and reports", true, true, true],
    ["Export", true, true, true],
    ["Decide access reviews", true, false, true],
    ["Approve provisioning", true, false, true],
    ["Block, delete, change sharing", true, false, false],
    ["Enable live removal", true, false, false],
    ["Change policies and alert rules", true, false, false],
  ];
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Govern" title="Roles" description={`Signed in as ${app.actor.displayName}. The preview switch in the header shows the console as a governance admin, an auditor, or a site owner. Helpdesk and access reviewer are assigned here.`} crumbs={[{ label: "Govern" }, { label: "Roles" }]} />
      <section className="og-card overflow-x-auto p-4">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-xs uppercase text-muted"><tr><th className="py-2">Action</th><th>Governance admin</th><th>Auditor</th><th>Site owner</th></tr></thead>
          <tbody>
            {matrix.map((row) => (
              <tr key={String(row[0])} className="border-t border-line">
                <td className="py-2">{row[0]}</td>
                <td>{row[1] ? "Yes" : "No"}</td>
                <td>{row[2] ? "Yes" : "No"}</td>
                <td>{row[3] ? "Yes" : "No"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <DataTable
        rows={app.tenant.roleAssignments}
        noun="assignments"
        rowKey={(row) => row.id}
        columns={[
          { id: "person", header: "Person", cell: (row) => <div><div className="font-medium">{row.person}</div><div className="text-xs text-muted">{row.email}</div></div> },
          { id: "role", header: "Role", cell: (row) => row.role },
          { id: "scope", header: "Scope", cell: (row) => row.scope },
          { id: "when", header: "Granted", cell: (row) => formatWhen(row.granted, false) },
        ]}
      />
    </div>
  );
}
