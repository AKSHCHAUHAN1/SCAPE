import React, { useMemo, useState } from 'react';
import { Search, ChevronLeft, ChevronRight, ChevronUp, ChevronDown } from 'lucide-react';
import { EmptyState } from '../ui/EmptyState.js';

export interface Column<T> {
  key: string;
  header: string;
  render?: (item: T) => React.ReactNode;
  sortable?: boolean;
  className?: string;
}

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  keyExtractor: (item: T) => string;
  searchPlaceholder?: string;
  searchFields?: (keyof T | string)[];
  pageSize?: number;
  isLoading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  actions?: React.ReactNode;
}

function sortableValue(value: unknown): string | number {
  if (typeof value === 'number') return value;
  if (value instanceof Date) return value.getTime();
  return String(value ?? '').toLocaleLowerCase();
}

export function DataTable<T extends Record<string, any>>({
  data,
  columns,
  keyExtractor,
  searchPlaceholder = 'Search records...',
  searchFields = [],
  pageSize = 10,
  isLoading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'There are no items to display.',
  actions,
}: DataTableProps<T>) {
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const filteredData = useMemo(() => {
    const term = searchTerm.trim().toLocaleLowerCase();
    if (!term) return data;
    return data.filter((item) => {
      const values = searchFields.length
        ? searchFields.map((field) => item[field])
        : Object.values(item);
      return values.some((value) => {
        if (value === null || value === undefined) return false;
        const normalized = Array.isArray(value) ? value.join(' ') : typeof value === 'object' ? JSON.stringify(value) : String(value);
        return normalized.toLocaleLowerCase().includes(term);
      });
    });
  }, [data, searchFields, searchTerm]);

  const sortedData = useMemo(() => {
    if (!sortKey) return filteredData;
    return [...filteredData].sort((left, right) => {
      const a = left[sortKey];
      const b = right[sortKey];
      if (a == null) return b == null ? 0 : 1;
      if (b == null) return -1;
      const aValue = sortableValue(a);
      const bValue = sortableValue(b);
      const order = aValue === bValue ? 0 : aValue < bValue ? -1 : 1;
      return sortDirection === 'asc' ? order : -order;
    });
  }, [filteredData, sortDirection, sortKey]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedData = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [pageSize, safePage, sortedData]);

  const handleSort = (key: string, sortable?: boolean) => {
    if (!sortable) return;
    setCurrentPage(1);
    if (sortKey !== key) {
      setSortKey(key);
      setSortDirection('asc');
    } else if (sortDirection === 'asc') {
      setSortDirection('desc');
    } else {
      setSortKey(null);
    }
  };

  const renderCell = (column: Column<T>, item: T) => column.render
    ? column.render(item)
    : String(item[column.key] ?? '');

  return (
    <section className="w-full" aria-label="Data records">
      <div className="flex flex-col justify-between gap-3 border-b border-border py-3 sm:flex-row sm:items-center">
        <label className="relative block w-full sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
          <span className="sr-only">Search records</span>
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => { setSearchTerm(event.target.value); setCurrentPage(1); }}
            placeholder={searchPlaceholder}
            className="min-h-10 w-full border-b border-border bg-transparent py-2 pl-9 pr-3 text-sm text-text placeholder:text-text-muted outline-none transition-colors focus:border-primary"
          />
        </label>
        {actions && <div className="flex w-full items-center gap-2 sm:w-auto">{actions}</div>}
      </div>

      {isLoading ? (
        <div className="space-y-3 py-4" aria-label="Loading records">
          {Array.from({ length: 4 }).map((_, index) => <div key={index} className="skeleton-shimmer h-12 border-b border-border bg-bg-secondary/70" />)}
        </div>
      ) : paginatedData.length === 0 ? (
        <div className="py-10"><EmptyState title={emptyTitle} description={emptyDescription} /></div>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-border text-[10px] font-semibold uppercase tracking-[0.13em] text-text-muted">
                  {columns.map((column) => {
                    const isSorted = sortKey === column.key;
                    return (
                      <th key={column.key} scope="col" className={`py-3 pr-5 first:pl-2 last:pr-2 ${column.className ?? ''}`}>
                        {column.sortable ? (
                          <button type="button" onClick={() => handleSort(column.key, true)} aria-label={`Sort by ${column.header}${isSorted ? `, currently ${sortDirection}ending` : ''}`} className="inline-flex min-h-8 items-center gap-1.5 text-inherit transition-colors hover:text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                            {column.header}
                            {isSorted ? sortDirection === 'asc' ? <ChevronUp className="h-3.5 w-3.5 text-primary" /> : <ChevronDown className="h-3.5 w-3.5 text-primary" /> : <span aria-hidden="true" className="text-text-muted/70">↕</span>}
                          </button>
                        ) : column.header}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {paginatedData.map((item) => (
                  <tr key={keyExtractor(item)} className="border-b border-border/70 transition-colors hover:bg-bg-secondary/60">
                    {columns.map((column) => <td key={column.key} className={`py-3.5 pr-5 align-middle text-sm text-text first:pl-2 last:pr-2 ${column.className ?? ''}`}>{renderCell(column, item)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-border md:hidden" aria-label="Records">
            {paginatedData.map((item) => (
              <li key={keyExtractor(item)} className="space-y-2.5 py-4 first:pt-3">
                {columns.map((column, index) => (
                  <div key={column.key} className={`flex min-w-0 items-start justify-between gap-4 ${index === 0 ? 'pb-1' : ''}`}>
                    <span className="shrink-0 pt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-text-muted">{column.header}</span>
                    <div className={`min-w-0 text-right text-sm text-text ${column.className ?? ''}`}>{renderCell(column, item)}</div>
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}

      {!isLoading && sortedData.length > 0 && (
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3 text-xs text-text-secondary">
          <p>
            Showing <span className="font-mono text-text tabular-nums">{(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, sortedData.length)}</span>
            {' '}of <span className="font-mono text-text tabular-nums">{sortedData.length}</span>
          </p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setCurrentPage(Math.max(1, safePage - 1))} disabled={safePage === 1} className="grid h-9 w-9 place-items-center border border-border text-text-secondary transition-colors hover:bg-bg-secondary disabled:cursor-not-allowed disabled:opacity-40" aria-label="Previous Page">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-12 text-center font-mono text-text tabular-nums">{safePage} / {totalPages}</span>
            <button type="button" onClick={() => setCurrentPage(Math.min(totalPages, safePage + 1))} disabled={safePage === totalPages} className="grid h-9 w-9 place-items-center border border-border text-text-secondary transition-colors hover:bg-bg-secondary disabled:cursor-not-allowed disabled:opacity-40" aria-label="Next Page">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </footer>
      )}
    </section>
  );
}
