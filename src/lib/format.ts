import type { SharingMode } from "@/data/types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatNumber(n: number) {
  return new Intl.NumberFormat("en-US").format(n);
}

export function formatWhen(iso: string | null | undefined, withTime = true) {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Never";
  const date = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  if (!withTime) return date;
  let h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, "0");
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${date}, ${h}:${m} ${ap} UTC`;
}

const FROZEN_NOW = Date.parse("2026-12-07T11:33:00Z");

export function relativeTime(iso: string | null | undefined) {
  if (!iso) return "Just now";
  const delta = FROZEN_NOW - Date.parse(iso);
  if (Number.isNaN(delta)) return "Just now";
  const minutes = Math.round(delta / 60000);
  if (minutes < 0) {
    const ahead = Math.abs(minutes);
    if (ahead < 60) return `in ${ahead}m`;
    const hoursAhead = Math.round(ahead / 60);
    if (hoursAhead < 48) return `in ${hoursAhead}h`;
    return `in ${Math.round(hoursAhead / 24)}d`;
  }
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 14) return `${days}d ago`;
  return formatWhen(iso, false);
}

export function dayBucket(iso: string): "Today" | "Yesterday" | "Earlier" {
  const day = iso.slice(0, 10);
  if (day === "2026-12-07") return "Today";
  if (day === "2026-12-06") return "Yesterday";
  return "Earlier";
}

export function formatDay(iso: string) {
  const d = new Date(iso.includes("T") ? iso : `${iso}T00:00:00Z`);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function formatGb(n: number) {
  const abs = Math.abs(n);
  if (abs >= 100) return `${formatNumber(Math.round(n))} GB`;
  return `${n.toFixed(1)} GB`;
}

export function formatStorage(gb: number) {
  if (gb < 0.01) return `${Math.max(1, Math.round(gb * 1024 * 1024))} KB`;
  if (gb < 1) return `${Math.round(gb * 1024)} MB`;
  return formatGb(gb);
}

export function formatMb(mb: number) {
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  if (mb >= 10) return `${Math.round(mb)} MB`;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(mb * 1024))} KB`;
}

export function formatPct(part: number, whole: number, digits = 1) {
  if (!whole) return "0%";
  return `${((part / whole) * 100).toFixed(digits)}%`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((part) => part && !part.startsWith("svc"))
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

const AVATAR = ["#0e6b66", "#185fa5", "#8a5a00", "#6d28d9", "#0d7a4f", "#9f2942", "#3f5560"];

export function avatarColor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR[hash % AVATAR.length];
}

export const SHARING_LABEL: Record<SharingMode, string> = {
  org: "Only people in your organization",
  "existing-guests": "Existing guests",
  "new-guests": "New and existing guests",
  anyone: "Anyone with the link",
};

export function siteHref(host: string, path: string, kind: string) {
  const oneDriveHost = host.replace(".sharepoint.com", "-my.sharepoint.com");
  const base = kind === "onedrive" ? oneDriveHost : host;
  return `https://${base}${path}`;
}

export function downloadBlob(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const esc = (cell: string | number | null | undefined) => `"${String(cell ?? "").replace(/"/g, '""')}"`;
  const body = rows.map((row) => row.map(esc).join(",")).join("\r\n");
  downloadBlob(filename, `\uFEFF${body}`, "text/csv;charset=utf-8");
}

export function downloadHtmlReport(filename: string, title: string, rows: string[][]) {
  const [head, ...rest] = rows;
  const th = (head ?? []).map((cell) => `<th>${escapeHtml(cell)}</th>`).join("");
  const tr = rest
    .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`)
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>body{font-family:Inter,Segoe UI,sans-serif;margin:32px;color:#12242c}h1{font-size:22px}p{color:#5c6e78}table{border-collapse:collapse;width:100%}th,td{border:1px solid #d8e1e5;padding:8px;font-size:12px;text-align:left}th{background:#f3f5f6}</style>
</head><body><h1>${escapeHtml(title)}</h1><p>OneGovern · printed ${escapeHtml(formatWhen(new Date().toISOString()))}. Open this file and print to PDF.</p><table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></body></html>`;
  downloadBlob(filename, html, "text/html;charset=utf-8");
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}
