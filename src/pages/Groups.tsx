import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { groupTypeLabel } from "@/data/metrics";
import type { Group, GroupType } from "@/data/types";
import { formatWhen } from "@/lib/format";
import { blockedReason } from "@/components/shell";
import { Badge, Button, ConfirmDialog, DangerZone, DataTable, Dialog, EmptyState, Kpi, PageHeader, PageSkeleton, useViewLoad } from "@/components/kit";

export function GroupsPage() {
  const app = useApp();
  const navigate = useNavigate();
  const [type, setType] = useState<"all" | GroupType>("all");
  const [query, setQuery] = useState("");
  const loading = useViewLoad(app.tenantId);
  const counts = {
    security: app.groups.filter((group) => group.type === "security").length,
    m365: app.groups.filter((group) => group.type === "m365").length,
    distribution: app.groups.filter((group) => group.type === "distribution").length,
    "mail-security": app.groups.filter((group) => group.type === "mail-security").length,
  };
  const rows = useMemo(
    () => app.groups.filter((group) => (type === "all" || group.type === type) && group.name.toLowerCase().includes(query.trim().toLowerCase())),
    [app.groups, type, query],
  );
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AccessCTRL"
        title="Groups"
        description="Security, Microsoft 365, distribution and mail-enabled security groups. Each name appears once. Security groups say they are not mail-enabled instead of showing a blank email."
        crumbs={[{ label: "Access", to: "/access" }, { label: "Groups" }]}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Security" value={String(counts.security)} hint="No mail address, by design" />
        <Kpi label="Microsoft 365" value={String(counts.m365)} hint="Team-connected where marked" />
        <Kpi label="Distribution" value={String(counts.distribution)} hint="Mail only" />
        <Kpi label="Mail-enabled security" value={String(counts["mail-security"])} hint="Security plus mail" />
      </div>
      <p className="text-xs text-muted">These four counts add up to {app.groups.length}. Directory Sync Admins appears once.</p>
      <div className="flex flex-wrap gap-2">
        <select className="og-input" value={type} aria-label="Group type" onChange={(event) => setType(event.target.value as "all" | GroupType)}>
          <option value="all">All types</option>
          <option value="security">Security</option>
          <option value="m365">Microsoft 365</option>
          <option value="distribution">Distribution</option>
          <option value="mail-security">Mail-enabled security</option>
        </select>
        <input className="og-input min-w-[220px] flex-1" placeholder="Search groups" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <DataTable
        rows={rows}
        resetKey={`${type}-${query}-${app.tenantId}`}
        noun="groups"
        rowKey={(group) => group.id}
        onRow={(group) => navigate(`/access/groups/${group.id}`)}
        columns={[
          { id: "name", header: "Name", sort: (group) => group.name, cell: (group) => <div><div className="font-medium">{group.name}</div><div className="text-xs text-muted">{group.email ?? "Not mail-enabled"}</div></div> },
          { id: "type", header: "Type", sort: (group) => group.type, cell: (group) => groupTypeLabel(group.type) },
          { id: "owner", header: "Owner", sort: (group) => owners(group, app.users), cell: (group) => group.ownerIds.length === 0 ? <Badge tone="bad">No owner</Badge> : owners(group, app.users) },
          { id: "members", header: "Members", sort: (group) => group.memberIds.length, cell: (group) => <span className="tabular">{group.memberIds.length}</span> },
          { id: "created", header: "Created", sort: (group) => group.created, cell: (group) => formatWhen(group.created, false) },
        ]}
      />
    </div>
  );
}

function owners(group: Group, users: { id: string; displayName: string }[]) {
  return group.ownerIds.map((id) => users.find((user) => user.id === id)?.displayName ?? "Unknown person").join(", ");
}

export function GroupDetailPage() {
  const { id } = useParams();
  const app = useApp();
  const navigate = useNavigate();
  const group = app.groups.find((item) => item.id === id);
  const [addOpen, setAddOpen] = useState(false);
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [picked, setPicked] = useState("");
  const loading = useViewLoad(id ?? "missing");
  if (loading) return <PageSkeleton />;
  if (!group) return <EmptyState title="This group is not in the tenant" body="Switch tenant or go back to the directory." action={<Link className="text-sm font-medium text-brand" to="/access/groups">Back to groups</Link>} />;
  const members = group.memberIds.map((memberId) => app.users.find((user) => user.id === memberId)).filter((user): user is NonNullable<typeof user> => Boolean(user));
  const guests = members.filter((user) => user.kind === "guest");
  const allowed = app.can("danger");
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AccessCTRL / Groups"
        title={group.name}
        description={group.description}
        crumbs={[{ label: "Access", to: "/access" }, { label: "Groups", to: "/access/groups" }, { label: group.name }]}
        meta={`${groupTypeLabel(group.type)} · ${group.visibility} · ${group.email ?? "Not mail-enabled"} · Created ${formatWhen(group.created, false)}`}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi label="Members" value={String(members.length)} hint="Including owners" />
        <Kpi label="Owners" value={String(group.ownerIds.length)} hint={group.ownerIds.length === 0 ? "This group needs an owner" : "Named below"} />
        <Kpi label="Guests" value={String(guests.length)} hint="External members" />
        <Kpi label="Nested groups" value={String(group.nestedGroupIds.length)} hint="Groups inside this group" />
        <Kpi label="Team" value={group.team ? "Yes" : "No"} hint={group.team ? "Connected to Microsoft Teams" : "Not a team"} />
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <section className="og-card p-4">
            <h2 className="text-sm font-semibold">Owners</h2>
            {group.ownerIds.length === 0 ? <p className="mt-2 text-sm text-muted">No owner. This is listed on Lifecycle.</p> : (
              <ul className="mt-2 space-y-1 text-sm">{group.ownerIds.map((ownerId) => {
                const person = app.users.find((user) => user.id === ownerId);
                return <li key={ownerId}>{person ? <Link className="text-brand" to={`/access/users/${person.id}`}>{person.displayName}</Link> : ownerId} <span className="text-muted">{person?.email}</span></li>;
              })}</ul>
            )}
          </section>
          <DataTable
            rows={members}
            noun="members"
            rowKey={(user) => user.id}
            onRow={(user) => navigate(`/access/users/${user.id}`)}
            columns={[
              { id: "name", header: "Name", cell: (user) => <div><div className="font-medium">{user.displayName}</div><div className="text-xs text-muted">{user.email}</div></div> },
              { id: "role", header: "Role", cell: (user) => group.ownerIds.includes(user.id) ? "Owner" : "Member" },
              { id: "kind", header: "Type", cell: (user) => user.kind === "guest" ? "Guest" : user.kind === "service" ? "Service" : "Member" },
            ]}
          />
        </div>
        <div className="space-y-4">
          <section className="og-card p-4">
            <h2 className="text-sm font-semibold">Manage</h2>
            <div className="mt-3 flex flex-col gap-2">
              <Button disabled={!allowed} title={blockedReason(allowed)} onClick={() => setAddOpen(true)}>Add members</Button>
              <Button onClick={() => navigate("/access/exposure")}>Open Exposure</Button>
              <Button onClick={() => navigate("/access/sweep")}>Review in Sweep</Button>
            </div>
          </section>
          <DangerZone>
            <Button variant="danger" disabled={!allowed} title={blockedReason(allowed)} onClick={() => setOwnerOpen(true)}>Change owners</Button>
            <Button variant="danger" disabled={!allowed} title={blockedReason(allowed)} onClick={() => { app.setGroupVisibility(group.id, group.visibility === "Public" ? "Private" : "Public"); app.notify(`Visibility is now ${group.visibility === "Public" ? "Private" : "Public"}.`); }}>Make {group.visibility === "Public" ? "private" : "public"}</Button>
          </DangerZone>
        </div>
      </div>
      <Dialog open={addOpen} title="Add a member" onClose={() => setAddOpen(false)}>
        <select className="og-input w-full" value={picked} onChange={(event) => setPicked(event.target.value)}>
          <option value="">Choose a person</option>
          {app.users.filter((user) => !user.deleted && !group.memberIds.includes(user.id)).slice(0, 40).map((user) => <option key={user.id} value={user.id}>{user.displayName} · {user.email}</option>)}
        </select>
        <div className="mt-3 flex justify-end"><Button variant="primary" disabled={!picked} onClick={() => { app.addGroupMember(group.id, picked); app.notify("Member added."); setAddOpen(false); setPicked(""); }}>Add</Button></div>
      </Dialog>
      <ConfirmDialog
        open={ownerOpen}
        title="Change owners"
        body={`Replace the owners of ${group.name} with ${app.actor.displayName}. Members stay as they are.`}
        confirmLabel="Change owners"
        requireText="OWNERS"
        onClose={() => setOwnerOpen(false)}
        onConfirm={() => { app.setGroupOwners(group.id, [app.actor.id]); app.notify("Owners updated."); }}
      />
    </div>
  );
}
