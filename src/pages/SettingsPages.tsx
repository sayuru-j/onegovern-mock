import { useState } from "react";
import { Link } from "react-router-dom";
import { TENANT_CHOICES, useApp } from "@/context/AppContext";
import { fileBreakdown, userStats } from "@/data/metrics";
import { formatNumber, formatWhen } from "@/lib/format";
import { blockedReason } from "@/components/shell";
import { Badge, Button, ErrorState, PageHeader, PageSkeleton, useViewLoad } from "@/components/kit";

export function SettingsPage() {
  const app = useApp();
  const loading = useViewLoad("settings");
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Settings" title="Settings" description="Appearance, the inactive-people threshold, and where alerts are delivered. Cold files stay at 180 days and do not follow the people threshold." crumbs={[{ label: "Settings" }]} />
      <section className="og-card p-4">
        <h2 className="text-sm font-semibold">Appearance</h2>
        <div className="mt-3 flex gap-2">
          <Button variant={app.theme === "light" ? "primary" : "soft"} onClick={() => app.setTheme("light")}>Light</Button>
          <Button variant={app.theme === "dark" ? "primary" : "soft"} onClick={() => app.setTheme("dark")}>Dark</Button>
        </div>
      </section>
      <section className="og-card p-4">
        <h2 className="text-sm font-semibold">Inactive people</h2>
        <p className="mt-1 text-sm text-muted">Used by Users, Outsider, guest reviews, Sweep and the governance score. It is not the cold-file rule.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {[30, 60, 90, 180].map((days) => (
            <Button key={days} variant={app.threshold === days ? "primary" : "soft"} disabled={!app.can("mutate")} title={blockedReason(app.can("mutate"))} onClick={() => app.setThreshold(days)}>{days} days</Button>
          ))}
        </div>
      </section>
      <section className="og-card p-4">
        <h2 className="text-sm font-semibold">Notifications</h2>
        <p className="mt-1 text-sm text-muted">These channels are what Configure alerts and the Alerts page send to.</p>
        <div className="mt-3 space-y-2 text-sm">
          <Toggle label="Email" checked={app.notifications.email} onChange={(email) => app.setNotifications({ email })} />
          <Toggle label="Microsoft Teams" checked={app.notifications.teams} onChange={(teams) => app.setNotifications({ teams })} />
          <Toggle label="Risk alerts" checked={app.notifications.risk} onChange={(risk) => app.setNotifications({ risk })} />
          <Toggle label="Review reminders" checked={app.notifications.reviews} onChange={(reviews) => app.setNotifications({ reviews })} />
          <label className="block">Digest
            <select className="og-input mt-1" value={app.notifications.digest} onChange={(event) => app.setNotifications({ digest: event.target.value as "off" | "daily" | "weekly" })}>
              <option value="off">Off</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>
        </div>
        <Link className="mt-3 inline-block text-sm text-brand" to="/govern/alerts">Open alert rules</Link>
      </section>
      <div className="flex gap-3 text-sm">
        <Link className="text-brand" to="/settings/tenants">Tenants</Link>
        <Link className="text-brand" to="/settings/data-status">Data status</Link>
      </div>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="og-switch">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="og-switch-track" aria-hidden />
      <span>{label}</span>
    </label>
  );
}

export function TenantsPage() {
  const app = useApp();
  const loading = useViewLoad("tenants");
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Settings" title="Tenants" description="Work is scoped to one tenant at a time. Switching reloads that tenant’s directory, inventory and risk lists." crumbs={[{ label: "Settings", to: "/settings" }, { label: "Tenants" }]} />
      <div className="grid gap-3 md:grid-cols-2">
        {TENANT_CHOICES.map((choice) => {
          const current = choice.id === app.tenantId;
          return (
            <article key={choice.id} className="og-card p-4">
              <div className="flex items-center gap-2"><h2 className="text-lg font-semibold">{choice.name}</h2>{current && <Badge tone="brand">Current</Badge>}</div>
              <p className="mt-1 text-sm text-muted">{choice.domain} · {choice.region}</p>
              <p className="mt-2 text-sm">Microsoft 365 consent granted. SharePoint, OneDrive, Entra ID and the audit log are connected.</p>
              {current && <p className="mt-2 text-sm">{userStats(app.users, app.threshold).total} accounts · {formatNumber(app.tenant.summary.totalFiles)} files · score uses this tenant’s live lists.</p>}
              <Button className="mt-3" variant="primary" disabled={current} onClick={() => app.setTenantId(choice.id)}>{current ? "In use" : "Switch to this tenant"}</Button>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function DataStatusPage() {
  const app = useApp();
  const [nonce, setNonce] = useState(0);
  const [retrying, setRetrying] = useState<string | null>(null);
  const loading = useViewLoad(`status-${nonce}`);
  const math = fileBreakdown(app.tenant.summary);
  if (loading) return <PageSkeleton />;
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Settings"
        title="Data status"
        description="Each connector shows its last success or a clear error with retry. The page does not sit on an endless spinner."
        crumbs={[{ label: "Settings", to: "/settings" }, { label: "Data status" }]}
        meta={`Inventory ${formatNumber(math.sum)} files · cold ${formatNumber(math.cold)}`}
        actions={<Button onClick={() => setNonce((value) => value + 1)}>Refresh</Button>}
      />
      <div className="grid gap-3 md:grid-cols-2">
        {app.connectors.map((connector) => (
          <article key={connector.id} className="og-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">{connector.name}</h2>
              <Badge tone={connector.status === "healthy" ? "good" : connector.status === "error" ? "bad" : "warn"}>{connector.status}</Badge>
            </div>
            {connector.status !== "error" && <p className="mt-2 text-sm">{connector.detail}</p>}
            <p className="mt-2 text-xs text-muted">{connector.records}{connector.lagMinutes != null ? ` · lag ${connector.lagMinutes} min` : ""} · last success {formatWhen(connector.lastSuccess)}</p>
            {connector.status === "error" && (
              <div className="mt-3">
                {retrying === connector.id ? <p className="text-sm">Retrying…</p> : (
                  <ErrorState title="Last run failed" body={connector.detail} onRetry={() => {
                    setRetrying(connector.id);
                    window.setTimeout(() => {
                      app.retryConnector(connector.id);
                      setRetrying(null);
                      app.notify(`${connector.name} is healthy.`);
                    }, 700);
                  }} />
                )}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
