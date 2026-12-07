import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BellAlertIcon, BellIcon, CheckCircleIcon, ShieldExclamationIcon, SignalIcon } from "@heroicons/react/24/outline";
import { useApp } from "@/context/AppContext";
import { dayBucket, relativeTime } from "@/lib/format";
import { cn } from "@/lib/cn";

type Category = "security" | "review" | "sweep" | "sync";
type Filter = "all" | "unread" | Category;

interface Note {
  id: string;
  title: string;
  detail: string;
  at: string;
  severity: "Critical" | "High" | "Medium" | "Info";
  category: Category;
  href: string;
  unread: boolean;
}

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "security", label: "Security" },
  { id: "review", label: "Reviews" },
  { id: "sweep", label: "Sweep" },
  { id: "sync", label: "Sync" },
];

const RULE_CATEGORY: Record<string, Category> = {
  "ar-anyone": "security",
  "ar-guest": "review",
  "ar-owner": "review",
  "ar-sweep": "sweep",
  "ar-preview": "sync",
};

export function NotificationCenter() {
  const app = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [localRead, setLocalRead] = useState<Set<string>>(() => new Set());
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const notes = useMemo<Note[]>(() => {
    const fromAlerts: Note[] = app.alerts.map((alert) => ({
      id: alert.id,
      title: alert.title,
      detail: alert.detail,
      at: alert.at,
      severity: alert.severity,
      category: alert.title.toLowerCase().includes("mirror") ? "sweep" : (RULE_CATEGORY[alert.ruleId] ?? "security"),
      href: alert.href,
      unread: !alert.acknowledged,
    }));
    const sync: Note[] = app.connectors.filter((connector) => connector.status === "error").map((connector) => ({
      id: `sync-${connector.id}`,
      title: `${connector.name} sync error`,
      detail: connector.detail,
      at: connector.lastSuccess ?? "2026-12-06T02:11:00Z",
      severity: "Critical",
      category: "sync",
      href: "/settings/data-status",
      unread: !localRead.has(`sync-${connector.id}`),
    }));
    const sweep: Note = {
      id: "sweep-last",
      title: "Sweep finished",
      detail: "The last stale-access sweep is ready to review. Live removal stays off until you enable it.",
      at: app.lastSweepRun,
      severity: "Info",
      category: "sweep",
      href: "/access/sweep",
      unread: !localRead.has("sweep-last"),
    };
    const reviews: Note[] = app.campaigns.filter((campaign) => campaign.status !== "completed").map((campaign) => ({
      id: `review-${campaign.id}`,
      title: `Review due · ${campaign.name}`,
      detail: `${campaign.scope}. Owner ${campaign.owner}.`,
      at: campaign.due,
      severity: "High" as const,
      category: "review" as const,
      href: `/govern/reviews/${campaign.id}`,
      unread: !localRead.has(`review-${campaign.id}`),
    }));
    return [...fromAlerts, ...sync, sweep, ...reviews].sort((a, b) => b.at.localeCompare(a.at));
  }, [app.alerts, app.connectors, app.lastSweepRun, app.campaigns, localRead]);

  const unread = notes.filter((note) => note.unread).length;
  const visible = notes.filter((note) => {
    if (filter === "unread") return note.unread;
    if (filter === "all") return true;
    return note.category === filter;
  });
  const groups = ["Today", "Yesterday", "Earlier"] as const;

  const markOne = (note: Note) => {
    if (note.id.startsWith("al-")) app.ackAlert(note.id);
    else setLocalRead((current) => new Set(current).add(note.id));
  };
  const markAll = () => {
    app.markAllAlertsRead();
    setLocalRead(new Set(notes.map((note) => note.id)));
  };
  const openNote = (note: Note) => {
    markOne(note);
    setOpen(false);
    navigate(note.href);
  };

  return (
    <div className="relative" ref={rootRef}>
      <button type="button" className="og-icon-btn" data-role="bell" aria-haspopup="dialog" aria-expanded={open} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} title="Notifications" onClick={() => setOpen((value) => !value)}>
        <BellIcon width={16} height={16} />
      </button>
      {unread > 0 && <span className="og-bell-badge" aria-hidden>{unread > 9 ? "9+" : unread}</span>}
      {open && (
        <div className="og-note-drawer" role="dialog" aria-label="Notifications">
          <header className="og-note-head">
            <strong>Notifications</strong>
            <button type="button" className="text-xs font-semibold text-brand" onClick={markAll} disabled={unread === 0}>Mark all read</button>
          </header>
          <div className="og-note-tabs" role="tablist" aria-label="Notification filters">
            {FILTERS.map((item) => (
              <button key={item.id} type="button" role="tab" aria-selected={filter === item.id} className={cn(filter === item.id && "is-on")} onClick={() => setFilter(item.id)}>{item.label}</button>
            ))}
          </div>
          <div className="og-note-list">
            {visible.length === 0 ? (
              <div className="og-note-empty">
                <BellIcon width={22} height={22} aria-hidden />
                <p data-role="notice-empty">{filter === "all" || filter === "unread" ? "You're all caught up." : "Nothing in this view."}</p>
              </div>
            ) : groups.map((day) => {
              const items = visible.filter((note) => dayBucket(note.at) === day);
              if (items.length === 0) return null;
              return (
                <section key={day}>
                  <h3>{day}</h3>
                  {items.map((note) => <NoteRow key={note.id} note={note} onOpen={() => openNote(note)} onRead={() => markOne(note)} />)}
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function NoteRow({ note, onOpen, onRead }: { note: Note; onOpen: () => void; onRead: () => void }) {
  const Icon = note.category === "security" ? ShieldExclamationIcon : note.category === "review" ? BellAlertIcon : note.category === "sweep" ? CheckCircleIcon : SignalIcon;
  return (
    <article className={cn("og-note", note.unread && "is-unread")} data-severity={note.severity}>
      <Icon width={16} height={16} aria-hidden />
      <button type="button" className="og-note-main" onClick={onOpen}>
        <span className="og-note-title">{note.title}</span>
        <span className="og-note-detail">{note.detail}</span>
        <span className="og-note-meta">{labelFor(note.category)} · {relativeTime(note.at)}</span>
      </button>
      {note.unread && <button type="button" className="og-note-read" aria-label={`Mark ${note.title} read`} onClick={onRead}>Read</button>}
    </article>
  );
}

function labelFor(category: Category) {
  if (category === "security") return "Security alert";
  if (category === "review") return "Review due";
  if (category === "sweep") return "Sweep";
  return "Sync";
}
