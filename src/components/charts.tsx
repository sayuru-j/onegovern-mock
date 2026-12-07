import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { SeriesPoint } from "@/data/types";
import { useApp } from "@/context/AppContext";
import { formatDay, formatGb, formatNumber } from "@/lib/format";

function palette(theme: "light" | "dark") {
  return theme === "dark"
    ? { ink: "#9baec5", grid: "#25354a", brand: "#22c5dc", amber: "#f1c46b", fill: "rgba(34,197,220,0.16)" }
    : { ink: "#5b6e80", grid: "#dce6ed", brand: "#087a94", amber: "#865a00", fill: "rgba(8,122,148,0.12)" };
}

export function ActivityChart({ series }: { series: SeriesPoint[] }) {
  const { theme } = useApp();
  const color = palette(theme);
  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={series} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={color.grid} vertical={false} />
        <XAxis dataKey="date" tickFormatter={formatDay} tick={{ fill: color.ink, fontSize: 11 }} interval={4} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: color.ink, fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
        <Tooltip
          contentStyle={{ background: "var(--bg-elev)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 12 }}
          labelFormatter={(label) => formatDay(String(label))}
          formatter={(value, name) => [formatNumber(Number(value)), name === "accesses" ? "Accesses" : name === "modifications" ? "Modifications" : "Downloads"]}
        />
        <Line type="monotone" dataKey="accesses" stroke={color.brand} strokeWidth={2} dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function StorageChart({ series }: { series: SeriesPoint[] }) {
  const { theme } = useApp();
  const color = palette(theme);
  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={series} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={color.grid} vertical={false} />
        <XAxis dataKey="date" tickFormatter={formatDay} tick={{ fill: color.ink, fontSize: 11 }} interval={4} axisLine={false} tickLine={false} />
        <YAxis yAxisId="s" tickFormatter={(value) => `${value}`} tick={{ fill: color.ink, fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
        <YAxis yAxisId="a" orientation="right" tick={{ fill: color.ink, fontSize: 11 }} axisLine={false} tickLine={false} width={32} />
        <Tooltip
          contentStyle={{ background: "var(--bg-elev)", border: "1px solid var(--line)", borderRadius: 10, fontSize: 12 }}
          labelFormatter={(label) => formatDay(String(label))}
          formatter={(value, name) => [name === "storageGb" ? formatGb(Number(value)) : formatNumber(Number(value)), name === "storageGb" ? "Storage" : "File activity"]}
        />
        <Area yAxisId="s" type="monotone" dataKey="storageGb" stroke={color.brand} fill={color.fill} strokeWidth={2} />
        <Line yAxisId="a" type="monotone" dataKey="accesses" stroke={color.amber} strokeWidth={2} dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
