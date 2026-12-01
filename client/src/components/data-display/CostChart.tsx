import React from 'react';
import {
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useThemeStore } from '../../store/themeStore.js';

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

export const CostChart: React.FC<CostChartProps> = ({
  monthlyTrend = [],
  serviceBreakdown = [],
  currency = 'USD',
  className = '',
}) => {
  const resolvedTheme = useThemeStore((state) => state.resolvedTheme);
  const strokeColor = resolvedTheme === 'dark' ? '#5B73FF' : '#3B52EC';

  const formatCurrency = (val: number) => `$${val.toFixed(2)} ${currency}`;
  const maxServiceCost = Math.max(0, ...serviceBreakdown.map((item) => Math.abs(item.amountUsd)));

  return (
    <div className={`grid grid-cols-1 gap-6 lg:grid-cols-3 ${className}`}>
      {/* Monthly Trend Area Chart */}
      <section
        className="flex flex-col rounded-2xl border border-border bg-surface p-5 shadow-sm lg:col-span-2"
        aria-label="Monthly cost trend"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h4 className="font-display text-base font-bold text-text">Monthly Spend Trend</h4>
            <p className="text-xs text-text-secondary">
              AWS Cost Explorer spend grouped by billing month
            </p>
          </div>
          <span className="rounded-full border border-primary/20 bg-primary-light px-2.5 py-0.5 font-mono text-[11px] font-medium text-primary tabular-nums">
            {monthlyTrend.length} Months Tracked
          </span>
        </div>

        <div className="h-64 w-full" role="img" aria-label="Area chart showing AWS cost by month">
          {monthlyTrend.length === 0 ? (
            <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-border text-xs text-text-muted">
              No historical trend data available yet
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyTrend} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="costGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={strokeColor} stopOpacity={resolvedTheme === 'dark' ? 0.34 : 0.24} />
                    <stop offset="100%" stopColor={strokeColor} stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="var(--color-chart-grid)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  stroke="var(--color-chart-axis)"
                  fontSize={11}
                  fontFamily="var(--font-mono)"
                  tickLine={false}
                  axisLine={{ stroke: 'var(--color-chart-grid)' }}
                />
                <YAxis
                  stroke="var(--color-chart-axis)"
                  fontSize={11}
                  fontFamily="var(--font-mono)"
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => `$${val}`}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload as MonthlyTrendItem;
                      const idx = monthlyTrend.findIndex((item) => item.month === data.month);
                      const prev = idx > 0 ? monthlyTrend[idx - 1].amountUsd : null;
                      const deltaPct =
                        prev !== null && prev !== 0
                          ? ((data.amountUsd - prev) / prev) * 100
                          : null;

                      return (
                        <div className="rounded-xl border border-border bg-surface/95 p-3 text-xs shadow-xl backdrop-blur-md">
                          <p className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
                            {data.month}
                          </p>
                          <p className="mt-1 font-mono text-sm font-bold text-primary tabular-nums">
                            {formatCurrency(data.amountUsd)}
                          </p>
                          {deltaPct !== null && (
                            <p
                              className={`mt-1 font-mono text-[10px] font-semibold tabular-nums ${
                                deltaPct <= 0 ? 'text-emerald-400' : 'text-amber-400'
                              }`}
                            >
                              {deltaPct >= 0 ? '+' : ''}
                              {deltaPct.toFixed(1)}% vs prior month
                            </p>
                          )}
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="amountUsd"
                  stroke={strokeColor}
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#costGradient)"
                  animationDuration={750}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Exact AWS service-group amounts */}
      <section
        className="flex flex-col rounded-2xl border border-border bg-surface p-5 shadow-sm"
        aria-label="Cost by AWS service"
      >
        <div className="mb-4">
          <h4 className="font-display text-base font-bold text-text">AWS service totals</h4>
          <p className="text-xs text-text-secondary">
            Exact Cost Explorer service-group amounts
          </p>
        </div>

        <div className="h-64 w-full overflow-y-auto pr-1" aria-label="AWS Cost Explorer amounts grouped by service">
          {serviceBreakdown.length === 0 ? (
            <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-border p-4 text-center text-xs text-text-muted">
              No exact AWS service-group breakdown is available for these records.
            </div>
          ) : (
            <ul className="space-y-4">
              {serviceBreakdown.map((item) => (
                <li key={item.serviceName}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                    <span className="truncate text-text-secondary">{item.serviceName}</span>
                    <span
                      className={`shrink-0 font-mono font-semibold tabular-nums ${
                        item.amountUsd < 0 ? 'text-danger' : 'text-text'
                      }`}
                    >
                      {item.amountUsd < 0 ? '−' : ''}
                      {formatCurrency(Math.abs(item.amountUsd))}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-bg-secondary">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        item.amountUsd < 0 ? 'bg-danger/70' : 'bg-primary'
                      }`}
                      style={{
                        width: `${maxServiceCost ? (Math.abs(item.amountUsd) / maxServiceCost) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};
