import { useEffect, useMemo, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ChevronDownIcon, ChevronRightIcon, ChevronUpDownIcon, ChevronUpIcon, ExclamationTriangleIcon, MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router-dom";
import { classifyFile, countsAsCold, fileBreakdown, COLD_DEFINITION, INACTIVE_FILE_DEFINITION, NEVER_DEFINITION } from "@/data/metrics";
import type { ActivityClass, FileSummary } from "@/data/types";
import { avatarColor, formatNumber, formatPct, initials } from "@/lib/format";
import { cn } from "@/lib/cn";

export function Button({ variant = "soft", className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "soft" | "ghost" | "danger" }) {
  const variantClass = { primary: "og-btn og-btn-primary", soft: "og-btn og-btn-soft", ghost: "og-btn og-btn-ghost", danger: "og-btn og-btn-danger" }[variant];
  return <button className={cn(variantClass, className)} {...props} />;
}

const BADGE: Record<string, string> = {
  neutral: "bg-sunken text-ink",
  good: "bg-[var(--good-soft)] text-[var(--good)]",
  warn: "bg-[var(--warn-soft)] text-[var(--warn)]",
  bad: "bg-[var(--bad-soft)] text-[var(--bad)]",
  info: "bg-[var(--info-soft)] text-[var(--info)]",
  brand: "bg-[var(--brand-soft)] text-brand",
};

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof BADGE; children: ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium leading-5", BADGE[tone])}>{children}</span>;
}

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white"
      style={{ width: size, height: size, background: avatarColor(name) }}
      aria-hidden
    >
      {initials(name) || "•"}
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  meta,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  meta?: string;
  actions?: ReactNode;
  crumbs?: { label: string; to?: string }[];
}) {
  useEffect(() => {
    document.title = `${title} · OneGovern`;
  }, [title]);
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="og-eyebrow">{eyebrow}</div>
        <h1 className="og-title">{title}</h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-muted">{description}</p>
        {meta && <p className="mt-2 text-xs text-faint">{meta}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Kpi({
  label,
  value,
  hint,
  testId,
  to,
  linkLabel = "Open",
}: {
  label: string;
  value: string;
  hint: string;
  testId?: string;
  to?: string;
  linkLabel?: string;
}) {
  return (
    <article className="og-card og-kpi" data-testid={testId}>
      <div className="og-kpi-label">{label}</div>
      <div className="og-kpi-value tabular" data-testid={testId ? `${testId}-value` : undefined}>{value}</div>
      <p className="og-kpi-hint">{hint}</p>
      {to && (
        <Link to={to} className="og-kpi-link">
          {linkLabel}
        </Link>
      )}
    </article>
  );
}

export function Callout({ tone = "info", title, children }: { tone?: "info" | "warn" | "bad" | "good"; title: string; children: ReactNode }) {
  const styles = {
    info: "border-[var(--info)]/30 bg-[var(--info-soft)]",
    warn: "border-[var(--warn)]/30 bg-[var(--warn-soft)]",
    bad: "border-[var(--bad)]/35 bg-[var(--bad-soft)]",
    good: "border-[var(--good)]/30 bg-[var(--good-soft)]",
  }[tone];
  return (
    <div className={cn("rounded-xl border px-4 py-3 text-sm", styles)}>
      <div className="font-semibold text-ink">{title}</div>
      <div className="mt-1 text-[13px] leading-5 text-muted">{children}</div>
    </div>
  );
}

export function DangerZone({ title = "Danger zone", children }: { title?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-[var(--bad)]/35 bg-[var(--bad-soft)] p-4">
      <h2 className="text-sm font-semibold text-[var(--bad)]">{title}</h2>
      <p className="mt-1 text-xs leading-5 text-muted">These actions change sign-in or access. Each one asks you to confirm by typing a word.</p>
      <div className="mt-3 flex flex-col gap-2">{children}</div>
    </section>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-full bg-sunken text-brand">
        <MagnifyingGlassIcon width={22} height={22} aria-hidden />
      </div>
      <h3 className="mt-3 text-sm font-semibold">{title}</h3>
      <p className="mt-1 max-w-md text-sm leading-6 text-muted">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ title, body, onRetry }: { title: string; body: string; onRetry?: () => void }) {
  return (
    <div className="rounded-xl border border-[var(--bad)]/35 bg-[var(--bad-soft)] px-4 py-4" role="alert">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--bad)]"><ExclamationTriangleIcon width={16} height={16} aria-hidden />{title}</h3>
      <p className="mt-1 text-sm text-muted">{body}</p>
      {onRetry && (
        <Button className="mt-3" variant="danger" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading</span>
      <div className="og-skel h-3 w-28 rounded" />
      <div className="og-skel h-9 w-64 rounded-lg" />
      <div className="og-skel h-4 w-full max-w-xl rounded" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="og-skel h-36 rounded-xl" />
        ))}
      </div>
      <div className="og-skel h-72 rounded-xl" />
    </div>
  );
}

export function useViewLoad(key: string, ms = 280) {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    const timer = window.setTimeout(() => setLoading(false), ms);
    return () => window.clearTimeout(timer);
  }, [key, ms]);
  return loading;
}

export function Dialog({ open, title, children, onClose }: { open: boolean; title: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#071014]/55 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div className="og-card max-h-[85vh] w-full max-w-lg overflow-auto p-5" role="dialog" aria-modal="true" aria-labelledby="og-dialog-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h2 id="og-dialog-title" className="text-lg font-semibold tracking-tight">{title}</h2>
          <button className="og-icon-btn" onClick={onClose} aria-label="Close" type="button">
            <XMarkIcon width={16} height={16} />
          </button>
        </div>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  requireText,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  requireText: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [typed, setTyped] = useState("");
  useEffect(() => setTyped(""), [open]);
  const ready = typed.trim().toUpperCase() === requireText.toUpperCase();
  return (
    <Dialog open={open} title={title} onClose={onClose}>
      <p className="text-sm leading-6 text-muted">{body}</p>
      <label className="mt-4 block text-sm">
        Type <span className="font-semibold text-ink">{requireText}</span> to confirm
        <input className="og-input mt-1 w-full" value={typed} autoFocus onChange={(event) => setTyped(event.target.value)} />
      </label>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="danger" disabled={!ready} onClick={() => { onConfirm(); onClose(); }}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}

export function Tabs({ tabs, value, onChange }: { tabs: { id: string; label: string; count?: number }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto border-b border-line" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={value === tab.id}
          className={cn("whitespace-nowrap border-b-2 px-3 py-2 text-sm", value === tab.id ? "border-[var(--brand-btn)] font-semibold text-ink" : "border-transparent text-muted hover:text-ink")}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.count != null && <span className="ml-1 tabular text-xs text-faint">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

export interface Column<T> {
  id: string;
  header: string;
  sort?: (row: T) => string | number;
  cell: (row: T) => ReactNode;
  className?: string;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onRow,
  noun,
  resetKey = "",
  initialPageSize = 25,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  onRow?: (row: T) => void;
  noun: string;
  resetKey?: string;
  initialPageSize?: number;
}) {
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ id: string; dir: "asc" | "desc" } | null>(null);
  useEffect(() => setPage(0), [resetKey, pageSize]);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((item) => item.id === sort.id);
    if (!column?.sort) return rows;
    const copy = [...rows].sort((a, b) => {
      const left = column.sort!(a);
      const right = column.sort!(b);
      if (typeof left === "number" && typeof right === "number") return left - right;
      return String(left).localeCompare(String(right));
    });
    return sort.dir === "asc" ? copy : copy.reverse();
  }, [rows, sort, columns]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const start = sorted.length === 0 ? 0 : safePage * pageSize + 1;
  const end = Math.min(sorted.length, (safePage + 1) * pageSize);
  const visible = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);
  return (
    <div className="og-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <div className="text-sm font-semibold" data-testid="table-total">{formatNumber(rows.length)} {noun}</div>
          <div className="text-xs text-muted">Showing {start}–{end} of {formatNumber(rows.length)}</div>
        </div>
        <label className="flex items-center gap-2 text-xs text-muted">
          Rows per page
          <select className="og-input h-8" value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>
            {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
      </div>
      {rows.length === 0 ? (
        <EmptyState title={`No ${noun}`} body="Nothing matches this filter. Clear the search or choose another category." />
      ) : (
        <div className="og-table-scroll">
          <table className="og-table">
            <thead>
              <tr>
                {columns.map((column) => {
                  const active = sort?.id === column.id;
                  return (
                    <th key={column.id} scope="col" aria-sort={column.sort ? (active ? (sort?.dir === "asc" ? "ascending" : "descending") : "none") : undefined} className={column.className}>
                      {column.sort ? (
                        <button
                          type="button"
                          className="og-sort"
                          data-active={active ? "true" : "false"}
                          aria-label={`Sort by ${column.header}`}
                          onClick={() => setSort((current) => ({ id: column.id, dir: current?.id === column.id && current.dir === "asc" ? "desc" : "asc" }))}
                        >
                          {column.header}
                          {active && sort?.dir === "asc" ? <ChevronUpIcon width={12} height={12} aria-hidden /> : active ? <ChevronDownIcon width={12} height={12} aria-hidden /> : <ChevronUpDownIcon width={12} height={12} aria-hidden />}
                        </button>
                      ) : column.header}
                    </th>
                  );
                })}
                {onRow && <th scope="col" className="w-10"><span className="sr-only">Open</span></th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr
                  key={rowKey(row)}
                  className={cn(onRow && "cursor-pointer")}
                  tabIndex={onRow ? 0 : undefined}
                  role={onRow ? "button" : undefined}
                  onClick={onRow ? (event) => {
                    const target = event.target as HTMLElement;
                    if (target.closest("a, button")) return;
                    onRow(row);
                  } : undefined}
                  onKeyDown={onRow ? (event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onRow(row);
                    }
                  } : undefined}
                >
                  {columns.map((column) => (
                    <td key={column.id} className={column.className}>{column.cell(row)}</td>
                  ))}
                  {onRow && (
                    <td className="w-10 text-faint">
                      <ChevronRightIcon width={16} height={16} aria-hidden />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > 0 && (
        <nav className="flex items-center justify-end gap-2 border-t border-line px-4 py-2" aria-label="Pagination">
          <Button variant="ghost" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>Previous</Button>
          <span className="tabular text-xs text-muted">Page {safePage + 1} of {pages}</span>
          <Button variant="ghost" disabled={safePage >= pages - 1} onClick={() => setPage(safePage + 1)}>Next</Button>
        </nav>
      )}
    </div>
  );
}

const CLASS_TONE: Record<ActivityClass, keyof typeof BADGE> = {
  hot: "brand",
  warm: "good",
  cool: "warn",
  cold: "info",
  never: "neutral",
};

export function ClassBadge({ lastAccess, created }: { lastAccess: string | null; created: string }) {
  const klass = classifyFile(lastAccess, created);
  const label = klass === "never" ? "Never accessed" : klass[0].toUpperCase() + klass.slice(1);
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge tone={CLASS_TONE[klass]}>{label}</Badge>
      {countsAsCold(lastAccess, created) && klass !== "cold" && <Badge tone="info">Counts as cold</Badge>}
    </span>
  );
}

export function FileMath({ summary }: { summary: FileSummary }) {
  const math = fileBreakdown(summary);
  return (
    <section className="og-card p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">How the file numbers add up</h2>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-muted">{COLD_DEFINITION} {INACTIVE_FILE_DEFINITION} {NEVER_DEFINITION}</p>
        </div>
        <div className="text-xs text-muted tabular">Cold {formatNumber(math.cold)} · Inactive files {formatNumber(math.inactive)}</div>
      </div>
      <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-sunken" aria-hidden>
        {math.slices.map((slice) => (
          <div key={slice.id} style={{ width: formatPct(slice.value, math.sum, 2), background: slice.color }} title={`${slice.label}: ${formatNumber(slice.value)}`} />
        ))}
      </div>
      <ul className="mt-3 grid gap-1 sm:grid-cols-2">
        {math.slices.map((slice) => (
          <li key={slice.id} className="flex items-center justify-between gap-3 text-xs">
            <span className="flex items-center gap-2 text-muted"><span className="h-2 w-2 rounded-full" style={{ background: slice.color }} />{slice.label}</span>
            <span className="tabular font-medium text-ink">{formatNumber(slice.value)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">
        These six slices add up to {formatNumber(math.sum)} files. Cold is the “last access over 180 days” slice plus the “never accessed and older than 180 days” slice: {formatNumber(summary.coldWithAccess)} + {formatNumber(summary.neverOlderThanCold)} = {formatNumber(math.cold)}.
      </p>
    </section>
  );
}

export function ScoreRing({ value }: { value: number }) {
  const radius = 52;
  const circ = 2 * Math.PI * radius;
  const color = value >= 80 ? "var(--good)" : value >= 65 ? "var(--warn)" : "var(--bad)";
  return (
    <svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label={`Governance score ${value} out of 100`}>
      <circle cx="70" cy="70" r={radius} fill="none" stroke="var(--line)" strokeWidth="10" />
      <circle
        className="og-score-arc"
        cx="70"
        cy="70"
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={circ - (value / 100) * circ}
        transform="rotate(-90 70 70)"
        style={{ transition: "stroke-dashoffset 700ms cubic-bezier(.2,.7,.2,1)" }}
      />
      <text x="70" y="66" textAnchor="middle" fontSize="32" fontWeight="650" fill="var(--ink)">{value}</text>
      <text x="70" y="86" textAnchor="middle" fontSize="11" fill="var(--muted)">out of 100</text>
    </svg>
  );
}

export function BarMeter({ value, tone = "brand" }: { value: number; tone?: "brand" | "warn" | "bad" | "good" }) {
  const color = { brand: "var(--brand-btn)", warn: "var(--warn)", bad: "var(--bad)", good: "var(--good)" }[tone];
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-sunken" role="meter" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color, transition: "width 500ms cubic-bezier(.2,.7,.2,1)" }} />
    </div>
  );
}
