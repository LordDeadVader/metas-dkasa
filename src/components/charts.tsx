import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, AreaChart, Area, PieChart, Pie, Cell, BarChart, Bar } from 'recharts';
import { brand } from '../config/brand';
import { formatBRL, formatBRL0 } from '../lib/format';

/** Paleta categórica (validada para os dois temas). */
export const PALETTE = [brand.primary, brand.secondary, '#f59e0b', '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#a855f7'];

const axis = { stroke: 'var(--muted)', fontSize: 11, tickLine: false, axisLine: false } as const;
const compact = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : formatBRL0(v));

function TooltipBox({ active, payload, label, labelFormatter }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string | number; labelFormatter?: (l: string | number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 font-semibold">{labelFormatter ? labelFormatter(label ?? '') : label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted">{p.name}:</span>
          <span className="tabular font-medium">{formatBRL(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

export interface SeriesDef {
  key: string;
  name: string;
  color?: string;
  dashed?: boolean;
}

export function MoneyLineChart({ data, xKey, series, xFormatter, height = 240, area = false }: { data: Record<string, number | string>[]; xKey: string; series: SeriesDef[]; xFormatter?: (v: string | number) => string; height?: number; area?: boolean }) {
  const Chart = area ? AreaChart : LineChart;
  return (
    <div style={{ height }} className="w-full" role="img" aria-label={`Gráfico: ${series.map((s) => s.name).join(', ')}`}>
      <ResponsiveContainer>
        <Chart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={xKey} {...axis} tickFormatter={xFormatter} minTickGap={24} />
          <YAxis {...axis} tickFormatter={compact} width={56} />
          <Tooltip content={<TooltipBox labelFormatter={xFormatter} />} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
          {series.map((s, i) =>
            area ? (
              <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color ?? PALETTE[i]} fill={s.color ?? PALETTE[i]} fillOpacity={0.15} strokeWidth={2} />
            ) : (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color ?? PALETTE[i]} strokeWidth={2.5} dot={false} strokeDasharray={s.dashed ? '5 4' : undefined} />
            ),
          )}
        </Chart>
      </ResponsiveContainer>
    </div>
  );
}

export function DonutChart({ data, height = 200 }: { data: { name: string; value: number }[]; height?: number }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row">
      <div style={{ height, width: height }} role="img" aria-label="Gráfico de distribuição">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" paddingAngle={2} stroke="none">
              {data.map((_, i) => (
                <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
              ))}
            </Pie>
            <Tooltip content={<TooltipBox />} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full flex-1 space-y-1.5 text-sm">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-3 shrink-0 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} />
            <span className="flex-1 truncate">{d.name}</span>
            <span className="tabular text-muted">{total ? Math.round((d.value / total) * 100) : 0}%</span>
            <span className="tabular w-28 text-right font-medium">{formatBRL(d.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MoneyBarChart({ data, xKey, series, height = 220, xFormatter }: { data: Record<string, number | string>[]; xKey: string; series: SeriesDef[]; height?: number; xFormatter?: (v: string | number) => string }) {
  return (
    <div style={{ height }} className="w-full" role="img" aria-label={`Gráfico de barras: ${series.map((s) => s.name).join(', ')}`}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={xKey} {...axis} tickFormatter={xFormatter} />
          <YAxis {...axis} tickFormatter={compact} width={56} />
          <Tooltip content={<TooltipBox labelFormatter={xFormatter} />} cursor={{ fill: 'var(--surface-2)' }} />
          {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
          {series.map((s, i) => (
            <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color ?? PALETTE[i]} radius={[6, 6, 0, 0]} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
