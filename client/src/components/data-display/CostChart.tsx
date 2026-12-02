import React, { useId } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from 'recharts';

interface MonthlyTrendItem {
  month: string;
  amountUsd: number;
}

interface ResourceBreakdownItem {
  serviceName: string;
  amountUsd: number;
}

interface CostChartProps {
  monthlyTrend?: MonthlyTrendItem[];
  serviceBreakdown?: ResourceBreakdownItem[];
  currency?: string;
  className?: string;
}

function formatMonth(month: string): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? month
    : new Intl.DateTimeFormat(undefined, { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(date);
}

export const CostChart: React.FC<CostChartProps> = ({
  monthlyTrend = [],
  serviceBreakdown = [],
  currency = 'USD',
  className = '',
}) => {
  const generatedId = useId().replace(/:/g, '');
  const gradientId = `spend-fill-${generatedId}`;
  const formatCurrency = (value: number) => new Intl.NumberFormat(undefined, {
    style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 4,
  }).format(value);

  const monthlyTooltip = ({ active, payload }: TooltipProps<number, string>) => {
    if (!active || !payload?.length) return null;
    const row = payload[0]?.payload as MonthlyTrendItem | undefined;
    if (!row) return null;
    const index = monthlyTrend.findIndex((item) => item.month === row.month);
    const previous = index > 0 ? monthlyTrend[index - 1]?.amountUsd : undefined;
    const change = previous && previous !== 0 ? ((row.amountUsd - previous) / previous) * 100 : undefined;
    return (
      <div className="min-w-40 border border-border/80 bg-surface/95 p-3 shadow-xl backdrop-blur-xl">
        <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-text-muted">{formatMonth(row.month)}</p>
        <p className="mt-1 font-mono text-base font-semibold text-primary-ink tabular-nums">{formatCurrency(row.amountUsd)}</p>
        {change !== undefined && <p className={`mt-1 font-mono text-[10px] tabular-nums ${change > 0 ? 'text-warning' : 'text-secondary'}`}>{change > 0 ? '+' : ''}{change.toFixed(1)}% vs prior month</p>}
      </div>
    );
  };

  const serviceTooltip = ({ active, payload }: TooltipProps<number, string>) => {
    if (!active || !payload?.length) return null;
    const row = payload[0]?.payload as ResourceBreakdownItem | undefined;
    if (!row) return null;
    return (
      <div className="max-w-64 border border-border/80 bg-surface/95 p-3 shadow-xl backdrop-blur-xl">
        <p className="truncate text-[10px] text-text-secondary">{row.serviceName}</p>
        <p className="mt-1 font-mono text-sm font-semibold text-secondary tabular-nums">{formatCurrency(row.amountUsd)}</p>
      </div>
    );
  };

  return (
    <div className={`grid min-w-0 grid-cols-1 gap-8 border-y border-border py-6 lg:grid-cols-5 ${className}`}>
      <section className="min-w-0 lg:col-span-3" aria-label="Monthly cost trend">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-text-muted">Cost Explorer · actuals</p>
            <h3 className="mt-1 font-display text-lg font-bold tracking-tight text-text">Monthly spend</h3>
          </div>
          <span className="font-mono text-[10px] text-text-muted tabular-nums">{monthlyTrend.length} billing periods</span>
        </div>
        <div className="h-64 w-full" role="img" aria-label="Area chart showing AWS cost by month">
          {monthlyTrend.length === 0 ? (
            <div className="flex h-full items-center justify-center border-y border-dashed border-border text-xs text-text-muted">No historical trend data available yet</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyTrend} margin={{ top: 12, right: 14, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-primary-ink)" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="var(--color-primary-ink)" stopOpacity={0.015} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--color-chart-grid)" strokeDasharray="2 5" vertical={false} />
                <XAxis dataKey="month" tickFormatter={formatMonth} tick={{ fill: 'var(--color-chart-axis)', fontSize: 10, fontFamily: 'var(--font-mono)' }} tickLine={false} axisLine={false} minTickGap={18} />
                <YAxis tickFormatter={(value: number) => `$${value}`} tick={{ fill: 'var(--color-chart-axis)', fontSize: 10, fontFamily: 'var(--font-mono)' }} tickLine={false} axisLine={false} width={54} />
                <Tooltip content={monthlyTooltip} cursor={{ stroke: 'var(--color-primary-ink)', strokeDasharray: '3 4', strokeOpacity: 0.8 }} />
                <Area type="monotone" dataKey="amountUsd" stroke="var(--color-primary-ink)" strokeWidth={2} fill={`url(#${gradientId})`} activeDot={{ r: 4, fill: 'var(--color-surface)', stroke: 'var(--color-primary-ink)', strokeWidth: 2 }} isAnimationActive />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      <section className="min-w-0 lg:col-span-2" aria-label="Cost by AWS service">
        <div className="mb-5">
          <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-text-muted">Resource mix</p>
          <h3 className="mt-1 font-display text-lg font-bold tracking-tight text-text">AWS service groups</h3>
        </div>
        <div className="h-64 w-full" role="img" aria-label="AWS Cost Explorer amounts grouped by service">
          {serviceBreakdown.length === 0 ? (
            <div className="flex h-full items-center justify-center border-y border-dashed border-border px-4 text-center text-xs text-text-muted">No exact AWS service-group breakdown is available for these records.</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={serviceBreakdown} layout="vertical" margin={{ top: 2, right: 8, left: 8, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-chart-grid)" strokeDasharray="2 5" horizontal={false} />
                <XAxis type="number" tickFormatter={(value: number) => `$${value}`} tick={{ fill: 'var(--color-chart-axis)', fontSize: 9, fontFamily: 'var(--font-mono)' }} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="serviceName" width={92} tick={{ fill: 'var(--color-chart-axis)', fontSize: 9 }} tickLine={false} axisLine={false} />
                <Tooltip content={serviceTooltip} cursor={{ fill: 'var(--color-primary-ink)', fillOpacity: 0.06 }} />
                <Bar dataKey="amountUsd" fill="var(--color-secondary)" radius={[0, 2, 2, 0]} maxBarSize={18} isAnimationActive />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        {serviceBreakdown.length > 0 && (() => {
          const totalServiceCost = serviceBreakdown.reduce((sum, item) => sum + Math.abs(item.amountUsd), 0);
          return (
            <ul className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {serviceBreakdown.slice(0, 4).map((item) => (
                <li key={item.serviceName} className="flex min-w-0 items-center justify-between gap-2 text-[10px]">
                  <span className="truncate text-text-muted">{item.serviceName}</span>
                  <span className="shrink-0 font-mono text-text-secondary tabular-nums">{totalServiceCost ? ((Math.abs(item.amountUsd) / totalServiceCost) * 100).toFixed(0) : 0}%</span>
                </li>
              ))}
            </ul>
          );
        })()}
      </section>
    </div>
  );
};
