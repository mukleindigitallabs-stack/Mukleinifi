import React from 'react';
import { Search, XCircle, type LucideIcon } from 'lucide-react';

export interface FilterTabOption {
  id: string;
  label: string;
  count?: number;
}

interface SegmentedTabsProps {
  tabs: FilterTabOption[];
  activeTab: string;
  onChange: (id: string) => void;
}

export const SegmentedTabs: React.FC<SegmentedTabsProps> = ({ tabs, activeTab, onChange }) => (
  <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-1">
    {tabs.map((tab) => {
      const isActive = tab.id === activeTab;
      return (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
            isActive
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>{tab.label}</span>
          {tab.count !== undefined && (
            <span
              className={`font-mono text-[11px] tabular-nums ${
                isActive ? 'text-teal-700 font-semibold' : 'text-slate-400'
              }`}
            >
              {tab.count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

interface TableSearchBarProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  rightSlot?: React.ReactNode;
}

export const TableSearchBar: React.FC<TableSearchBarProps> = ({
  value,
  onChange,
  placeholder = 'Search...',
  rightSlot,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/50 px-5 py-3">
    <div className="flex items-center gap-2 text-xs text-slate-500">{rightSlot}</div>
    <div className="relative w-full sm:w-64">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
      />
    </div>
  </div>
);

interface EmptyTableStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export const EmptyTableState: React.FC<EmptyTableStateProps> = ({
  icon: Icon = XCircle,
  title,
  description,
  action,
}) => (
  <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-400">
      <Icon className="h-5 w-5" />
    </div>
    <h3 className="mt-3 text-sm font-semibold text-slate-900">{title}</h3>
    {description && <p className="mt-1 max-w-md text-xs text-slate-500">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

interface PerPageFooterProps {
  total: number;
  perPage: number;
  onPerPageChange: (n: number) => void;
}

export const PerPageFooter: React.FC<PerPageFooterProps> = ({
  total,
  perPage,
  onPerPageChange,
}) => (
  <div className="flex items-center justify-between border-t border-slate-100 px-5 py-2.5 text-xs text-slate-500">
    <span className="tabular-nums">
      Showing {Math.min(perPage, total)} of {total}
    </span>
    <div className="flex items-center gap-2">
      <span>Per page</span>
      <select
        value={perPage}
        onChange={(e) => onPerPageChange(Number(e.target.value))}
        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
      >
        <option value={10}>10</option>
        <option value={25}>25</option>
        <option value={50}>50</option>
      </select>
    </div>
  </div>
);
