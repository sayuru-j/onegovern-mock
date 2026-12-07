import { useEffect, useMemo, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowsPointingInIcon, ArrowsPointingOutIcon, Bars2Icon, Bars3Icon, BookmarkIcon, ChevronDownIcon, ChevronUpDownIcon, ChevronUpIcon, ExclamationTriangleIcon, FunnelIcon, MagnifyingGlassIcon, ViewColumnsIcon, XMarkIcon } from "@heroicons/react/24/outline";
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
  compact,
}: {
  eyebrow: string;
  title: string;
  description: string;
  meta?: string;
  actions?: ReactNode;
  crumbs?: { label: string; to?: string }[];
  compact?: boolean;
}) {
  useEffect(() => {
    document.title = `${title} · OneGovern`;
  }, [title]);
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="og-eyebrow">{eyebrow}</div>
        <h1 className={compact ? "og-title og-title-compact" : "og-title"}>{title}</h1>
        <p className={cn("max-w-3xl text-muted", compact ? "text-xs leading-5" : "mt-1 text-sm leading-6")}>{description}</p>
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
  filterText?: (row: T) => string;
  cell: (row: T) => ReactNode;
  className?: string;
}

export interface RowMenuItem {
  id: string;
  label: string;
  onSelect: () => void;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onRow,
  noun,
  resetKey = "",
  initialPageSize = 25,
  toolbar,
  selectable = false,
  selected,
  onSelectedChange,
  rowMenu,
  tools = false,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  onRow?: (row: T) => void;
  noun: string;
  resetKey?: string;
  initialPageSize?: number;
  toolbar?: ReactNode;
  selectable?: boolean;
  selected?: ReadonlySet<string>;
  onSelectedChange?: (next: Set<string>) => void;
  rowMenu?: (row: T) => RowMenuItem[];
  tools?: boolean;
}) {
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ id: string; dir: "asc" | "desc" } | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [columnQuery, setColumnQuery] = useState<Record<string, string>>({});
  const [menu, setMenu] = useState<{ x: number; y: number; key: string } | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [density, setDensity] = useState<"compact" | "comfortable">("compact");
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(() => new Set());
  const [columnsOpen, setColumnsOpen] = useState(false);
  const shown = columns.filter((column) => !hiddenCols.has(column.id));
  const filterable = shown.some((column) => column.filterText);
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFullscreen(false);
    };
    document.body.style.overflow = "hidden";
    document.body.classList.add("og-fs");
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.body.classList.remove("og-fs");
      window.removeEventListener("keydown", onKey);
    };
  }, [fullscreen]);
  useEffect(() => {
    setPage(0);
    setColumnQuery({});
  }, [resetKey, pageSize]);
  const narrowed = useMemo(() => {
    const active = Object.entries(columnQuery).filter(([, value]) => value.trim());
    if (active.length === 0) return rows;
    return rows.filter((row) => active.every(([id, query]) => {
      const column = columns.find((item) => item.id === id);
      return (column?.filterText?.(row) ?? "").toLowerCase().includes(query.trim().toLowerCase());
    }));
  }, [rows, columnQuery, columns]);
  const sorted = useMemo(() => {
    if (!sort) return narrowed;
    const column = columns.find((item) => item.id === sort.id);
    if (!column?.sort) return narrowed;
    const copy = [...narrowed].sort((a, b) => {
      const left = column.sort!(a);
      const right = column.sort!(b);
      if (typeof left === "number" && typeof right === "number") return left - right;
      return String(left).localeCompare(String(right));
    });
    return sort.dir === "asc" ? copy : copy.reverse();
  }, [narrowed, sort, columns]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const start = sorted.length === 0 ? 0 : safePage * pageSize + 1;
  const end = Math.min(sorted.length, (safePage + 1) * pageSize);
  const visible = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);
  const visibleKeys = visible.map(rowKey);
  const allOnPage = selectable && visibleKeys.length > 0 && visibleKeys.every((id) => selected?.has(id));
  const menuRow = menu ? rows.find((row) => rowKey(row) === menu.key) : undefined;
  const menuItems = menuRow && rowMenu ? rowMenu(menuRow) : [];
  const toggleAll = () => {
    if (!onSelectedChange || !selected) return;
    const next = new Set(selected);
    if (allOnPage) visibleKeys.forEach((id) => next.delete(id));
    else visibleKeys.forEach((id) => next.add(id));
    onSelectedChange(next);
  };
  const toggleOne = (id: string) => {
    if (!onSelectedChange || !selected) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectedChange(next);
  };
  const card = (
    <div className={cn("og-card relative overflow-hidden", fullscreen && "og-fullscreen-card")}>
      <div className="og-dir-toolbar">
        {toolbar ?? <strong className="text-[13px]" data-testid="table-total">{formatNumber(rows.length)} {noun}</strong>}
        {tools && (
          <>
            <button type="button" className="og-icon-tool" aria-expanded={columnsOpen} aria-label="Choose columns" title="Choose columns" onClick={() => setColumnsOpen((value) => !value)}>
              <ViewColumnsIcon width={16} height={16} />
            </button>
            <button type="button" className="og-icon-tool" data-active={density === "comfortable" ? "true" : "false"} aria-pressed={density === "comfortable"} aria-label={density === "compact" ? "Use comfortable density" : "Use compact density"} title={density === "compact" ? "Use comfortable density" : "Use compact density"} onClick={() => setDensity((value) => (value === "compact" ? "comfortable" : "compact"))}>
              {density === "compact" ? <Bars2Icon width={16} height={16} aria-hidden /> : <Bars3Icon width={16} height={16} aria-hidden />}
            </button>
            <button type="button" className="og-icon-tool" data-active={fullscreen ? "true" : "false"} aria-pressed={fullscreen} aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"} title={fullscreen ? "Exit fullscreen (Esc)" : "Fullscreen"} onClick={() => setFullscreen((value) => !value)}>
              {fullscreen ? <ArrowsPointingInIcon width={16} height={16} /> : <ArrowsPointingOutIcon width={16} height={16} />}
            </button>
          </>
        )}
        {filterable && (
          <button type="button" className="og-icon-tool" data-active={showFilters ? "true" : "false"} aria-pressed={showFilters} aria-label={showFilters ? "Hide column filters" : "Show column filters"} title={showFilters ? "Hide column filters" : "Show column filters"} onClick={() => setShowFilters((value) => !value)}>
            <FunnelIcon width={16} height={16} />
          </button>
        )}
      </div>
      {sorted.length === 0 ? (
        <EmptyState title={`No ${noun}`} body="Nothing matches this filter. Clear the search or choose another category." />
      ) : (
        <div className="og-table-scroll">
          <table className="og-table" data-density={density}>
            <thead>
              <tr>
                {selectable && (
                  <th scope="col" className="og-col-check">
                    <input type="checkbox" checked={Boolean(allOnPage)} onChange={toggleAll} aria-label="Select all rows on this page" />
                  </th>
                )}
                {shown.map((column) => {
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
              </tr>
              {showFilters && filterable && (
                <tr className="og-filter-row">
                  {selectable && <th className="og-col-check" />}
                  {shown.map((column) => (
                    <th key={column.id}>
                      {column.filterText ? (
                        <input
                          className="og-input h-7 w-full text-xs"
                          type="search"
                          aria-label={`Filter ${column.header}`}
                          placeholder="Filter…"
                          value={columnQuery[column.id] ?? ""}
                          onChange={(event) => {
                            const value = event.target.value;
                            setColumnQuery((current) => ({ ...current, [column.id]: value }));
                            setPage(0);
                          }}
                        />
                      ) : null}
                    </th>
                  ))}
                </tr>
              )}
            </thead>
            <tbody>
              {visible.map((row) => {
                const id = rowKey(row);
                return (
                  <tr
                    key={id}
                    data-selected={selected?.has(id) ? "true" : "false"}
                    className={cn(onRow && "cursor-pointer")}
                    onContextMenu={rowMenu ? (event) => {
                      event.preventDefault();
                      setMenu({ x: event.clientX, y: event.clientY, key: id });
                    } : undefined}
                    onClick={onRow ? (event) => {
                      const target = event.target as HTMLElement;
                      if (target.closest("a, button, input, label")) return;
                      onRow(row);
                    } : undefined}
                  >
                    {selectable && (
                      <td className="og-col-check">
                        <input type="checkbox" checked={Boolean(selected?.has(id))} onChange={() => toggleOne(id)} aria-label={`Select row ${id}`} />
                      </td>
                    )}
                    {shown.map((column) => (
                      <td key={column.id} className={column.className}>{column.cell(row)}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <nav className="og-pager" aria-label="Pagination">
        <div className="og-pager-left">
          <span>Rows per page</span>
          <select aria-label="Rows per page" value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>
            {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
          <span className="tabular">{sorted.length === 0 ? "0–0" : `${start}–${end}`} of {formatNumber(sorted.length)}</span>
        </div>
        <div className="og-pager-right">
          <button type="button" disabled={safePage === 0} aria-label="Previous page" onClick={() => setPage(safePage - 1)}>‹</button>
          <button type="button" data-active="true" aria-current="page">{safePage + 1}</button>
          <button type="button" disabled={safePage >= pages - 1} aria-label="Next page" onClick={() => setPage(safePage + 1)}>›</button>
        </div>
      </nav>
      {menu && menuItems.length > 0 && (
        <div className="og-context" style={{ top: menu.y, left: menu.x }} role="menu" onMouseLeave={() => setMenu(null)}>
          {menuItems.map((item) => (
            <button key={item.id} type="button" role="menuitem" onClick={() => { item.onSelect(); setMenu(null); }}>{item.label}</button>
          ))}
        </div>
      )}
      {columnsOpen && tools && (
        <div className="og-col-panel" role="dialog" aria-label="Choose columns">
          <div className="mb-1 flex items-center justify-between">
            <strong className="text-sm">Choose columns</strong>
            <button type="button" className="og-icon-btn" aria-label="Close column selector" onClick={() => setColumnsOpen(false)}><XMarkIcon width={14} height={14} /></button>
          </div>
          <p className="mb-2 text-xs text-muted">Select the details to display in the table. Keep at least one column visible.</p>
          <div className="space-y-1">
            {columns.map((column) => {
              const visible = !hiddenCols.has(column.id);
              return (
                <label key={column.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={visible}
                    disabled={visible && shown.length === 1}
                    onChange={() => {
                      setHiddenCols((current) => {
                        const next = new Set(current);
                        if (next.has(column.id)) next.delete(column.id);
                        else if (shown.length > 1) next.add(column.id);
                        return next;
                      });
                    }}
                  />
                  {column.header || "Actions"}
                </label>
              );
            })}
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="ghost" disabled={hiddenCols.size === 0} onClick={() => setHiddenCols(new Set())}>Reset columns</Button>
            <Button variant="primary" onClick={() => setColumnsOpen(false)}>Done</Button>
          </div>
        </div>
      )}
    </div>
  );
  if (fullscreen) {
    return createPortal(
      <div className="og-fullscreen" role="dialog" aria-modal="true" aria-label={`${noun} fullscreen`}>
        {card}
      </div>,
      document.body,
    );
  }
  return card;
}

export function SavedViews({
  scope,
  current,
  onApply,
}: {
  scope: string;
  current: { category: string; query: string };
  onApply: (next: { category: string; query: string }) => void;
}) {
  const key = `og-views-${scope}`;
  const [views, setViews] = useState<{ name: string; category: string; query: string }[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) ?? "[]") as { name: string; category: string; query: string }[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const next = [...views.filter((view) => view.name !== trimmed), { name: trimmed, ...current }];
    setViews(next);
    localStorage.setItem(key, JSON.stringify(next));
    setOpen(false);
    setName("");
  };
  return (
    <>
      <select
        className="og-input h-8 max-w-[150px]"
        aria-label="Saved views"
        value=""
        onChange={(event) => {
          const view = views.find((item) => item.name === event.target.value);
          if (view) onApply({ category: view.category, query: view.query });
        }}
      >
        <option value="">Saved views</option>
        {views.map((view) => <option key={view.name} value={view.name}>{view.name}</option>)}
      </select>
      <button type="button" className="og-icon-tool" aria-label="Save view" title="Save view" onClick={() => setOpen(true)}>
        <BookmarkIcon width={16} height={16} aria-hidden />
      </button>
      <Dialog open={open} title="Save view" onClose={() => setOpen(false)}>
        <p className="text-sm text-muted">Saves the current category and search for this directory on this browser.</p>
        <label className="mt-3 block text-sm">Name
          <input className="og-input mt-1 w-full" value={name} onChange={(event) => setName(event.target.value)} placeholder="Inactive guests" />
        </label>
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="primary" disabled={!name.trim()} onClick={save}>Save view</Button>
        </div>
      </Dialog>
    </>
  );
}

export function DetailDrawer({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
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
    <div className="og-drawer-backdrop" onMouseDown={onClose}>
      <aside className="og-drawer" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(event) => event.stopPropagation()}>
        <header className="og-drawer-head">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold">{title}</h2>
            {subtitle && <p className="truncate text-xs text-muted">{subtitle}</p>}
          </div>
          <button type="button" className="og-icon-btn" aria-label="Close" onClick={onClose}><XMarkIcon width={16} height={16} /></button>
        </header>
        <div className="og-drawer-body">{children}</div>
        {footer && <footer className="og-drawer-foot">{footer}</footer>}
      </aside>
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
