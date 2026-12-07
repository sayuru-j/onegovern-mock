import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { personInactive } from "@/data/metrics";
import { formatWhen } from "@/lib/format";
import { Badge, Button, Callout, DataTable, PageHeader, PageSkeleton, Tabs, useViewLoad } from "@/components/kit";

export function OutsiderPage() {
  const app = useApp();
  const navigate = useNavigate();
  const loading = useViewLoad(app.tenantId);
  const [tab, setTab] = useState("activity");
  const [days, setDays] = useState(30);
  const [query, setQuery] = useState("");
  const cutoff = new Date(Date.parse("2026-12-07T11:33:00Z") - days * 86400000).toISOString();
  const activity = useMemo(() => app.tenant.guestActivity.filter((event) => event.at >= cutoff && `${event.guest} ${event.email} ${event.file}`.toLowerCase().includes(query.trim().toLowerCase())), [app.tenant.guestActivity, cutoff, query]);
  const guests = app.users.filter((user) => user.kind === "guest" && !user.deleted && personInactive(user, app.threshold) && `${user.displayName} ${user.email}`.toLowerCase().includes(query.trim().toLowerCase()));
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AccessCTRL"
        title="Outsider"
        description={`Guest risk for ${app.tenant.name}. Names and home emails are shown. Times are UTC. Inactive uses the same ${app.threshold}-day threshold as Users.`}
        crumbs={[{ label: "Access", to: "/access" }, { label: "Outsider" }]}
        meta={`Last scan ${formatWhen(app.tenant.scans.outsider)}`}
      />
      <Tabs tabs={[{ id: "activity", label: "External activity", count: activity.length }, { id: "inactive", label: "Inactive guests", count: guests.length }]} value={tab} onChange={setTab} />
      <div className="flex flex-wrap gap-2">
        {tab === "activity" ? (
          <select className="og-input" value={days} aria-label="Window" onChange={(event) => setDays(Number(event.target.value))}>
            {[7, 30, 90, 180].map((value) => <option key={value} value={value}>Last {value} days</option>)}
          </select>
        ) : (
          <Callout tone="info" title={`Inactive means no sign-in for ${app.threshold} days`}>File activity is not sign-in. A guest can be inactive and still have an old file event in the 180-day window. Change the threshold in Settings. It does not change which files are cold.</Callout>
        )}
        <input className="og-input min-w-[200px] flex-1" placeholder="Search guests" value={query} onChange={(event) => setQuery(event.target.value)} />
        <Button onClick={() => app.notify("Guest scan refreshed from the cached directory.")}>Refresh</Button>
      </div>
      {tab === "activity" ? (
        <DataTable
          rows={activity}
          noun="events"
          resetKey={`${days}-${query}`}
          rowKey={(event) => event.id}
          columns={[
            { id: "guest", header: "Guest", cell: (event) => <div><div className="font-medium">{event.guest}</div><div className="text-xs text-muted">{event.email}</div></div> },
            { id: "action", header: "Action", cell: (event) => event.action },
            { id: "file", header: "File", cell: (event) => event.file },
            { id: "site", header: "Site", cell: (event) => event.siteName },
            { id: "at", header: "When (UTC)", cell: (event) => formatWhen(event.at) },
          ]}
        />
      ) : (
        <DataTable
          rows={guests}
          noun="inactive guests"
          resetKey={`${app.threshold}-${query}`}
          rowKey={(user) => user.id}
          onRow={(user) => navigate(`/access/users/${user.id}`)}
          columns={[
            { id: "name", header: "Guest", cell: (user) => <div><div className="font-medium">{user.displayName}</div><div className="text-xs text-muted">{user.email}</div></div> },
            { id: "last", header: "Last sign-in (UTC)", cell: (user) => formatWhen(user.lastSignIn) },
            { id: "groups", header: "Groups", cell: (user) => String(user.groupIds.length) },
            { id: "state", header: "State", cell: () => <Badge tone="warn">Inactive</Badge> },
            { id: "link", header: "", cell: (user) => <Link className="text-brand" to={`/access/users/${user.id}`} onClick={(event) => event.stopPropagation()}>Open</Link> },
          ]}
        />
      )}
    </div>
  );
}
