import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { SeriesPoint } from "@/data/types";
import { useApp } from "@/context/AppContext";
import { formatDay, formatGb, formatNumber } from "@/lib/format";

function palette(theme: "light" | "dark") {
  return theme === "dark"
    ? { ink: "#9baec5", grid: "#25354a", brand: "#22c5dc", amber: "#f1c46b" }
    : { ink: "#5b6e80", grid: "#dce6ed", brand: "#087a94", amber: "#865a00" };
}

function Tip({ active, payload, label }: { active?: boolean; payload?: Array<{ name?: string; value?: number; color?: string }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="og-tip">
      <div className="mb-1 font-semibold text-ink">{formatDay(String(label))}</div>
      {payload.map((item) => (
        <div key={String(item.name)} className="flex items-center justify-between gap-4 text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: item.color }} />
            {item.name === "accesses" ? "Accesses" : item.name === "modifications" ? "Modifications" : item.name === "storageGb" ? "Storage" : "Downloads"}
          </span>
          <span className="tabular font-medium text-ink">{item.name === "storageGb" ? formatGb(Number(item.value)) : formatNumber(Number(item.value))}</span>
        </div>
      ))}
    </div>
  );
}

const axis = (fill: string) => ({ fill, fontSize: 11, fontFamily: "Manrope Variable, Segoe UI, sans-serif" });

export function ActivityChart({ series }: { series: SeriesPoint[] }) {
  const { theme } = useApp();
  const color = palette(theme);
  return (
    <div className="h-[260px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={series} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="og-activity-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color.brand} stopOpacity={0.28} />
              <stop offset="100%" stopColor={color.brand} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={color.grid} vertical={false} />
          <XAxis dataKey="date" tickFormatter={formatDay} tick={axis(color.ink)} interval={4} axisLine={false} tickLine={false} />
          <YAxis tick={axis(color.ink)} axisLine={false} tickLine={false} width={40} />
          <Tooltip content={<Tip />} cursor={{ stroke: color.grid }} />
          <Area type="monotone" dataKey="accesses" stroke={color.brand} fill="url(#og-activity-fill)" strokeWidth={2.25} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StorageChart({ series }: { series: SeriesPoint[] }) {
  const { theme } = useApp();
  const color = palette(theme);
  return (
    <div className="h-[260px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={series} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="og-storage-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color.brand} stopOpacity={0.3} />
              <stop offset="100%" stopColor={color.brand} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={color.grid} vertical={false} />
          <XAxis dataKey="date" tickFormatter={formatDay} tick={axis(color.ink)} interval={4} axisLine={false} tickLine={false} />
          <YAxis yAxisId="s" tickFormatter={(value) => `${value}`} tick={axis(color.ink)} axisLine={false} tickLine={false} width={36} />
          <YAxis yAxisId="a" orientation="right" tick={axis(color.ink)} axisLine={false} tickLine={false} width={32} />
          <Tooltip content={<Tip />} cursor={{ stroke: color.grid }} />
          <Area yAxisId="s" type="monotone" dataKey="storageGb" stroke={color.brand} fill="url(#og-storage-fill)" strokeWidth={2.25} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
          <Line yAxisId="a" type="monotone" dataKey="accesses" stroke={color.amber} strokeWidth={2} dot={false} activeDot={{ r: 3, strokeWidth: 0 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
