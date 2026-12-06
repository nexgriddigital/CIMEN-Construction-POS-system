import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, RotateCcw, Search } from 'lucide-react';
import { usePosStore } from '../context/PosStoreContext';
import { AppSection } from '../types/pos';
import { downloadExcelWorkbook, downloadTablePdf } from '../utils/documentExport';
import { formatMoney } from '../utils/posMath';
import {
  ActivityCategory,
  buildActivityFeed,
  filterActivityFeed,
} from '../utils/posActivity';

interface ActivitiesViewProps {
  onNavigate: (section: AppSection) => void;
}

const CATEGORY_TABS: Array<{ id: 'all' | ActivityCategory; label: string }> = [
  { id: 'all', label: 'All Activities' },
  { id: 'sale', label: 'Sales' },
  { id: 'credit_payment', label: 'Credit Payments' },
  { id: 'purchase', label: 'Purchases' },
  { id: 'expense', label: 'Expenses' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'session', label: 'Sessions' },
];

export function ActivitiesView({ onNavigate }: ActivitiesViewProps) {
  const { sales, purchases, expenses, inventory, deviceSessions, workspace } =
    usePosStore();

  const [category, setCategory] = useState<'all' | ActivityCategory>('all');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const allEvents = useMemo(
    () =>
      buildActivityFeed({
        sales,
        purchases,
        expenses,
        inventory,
        deviceSessions,
      }),
    [sales, purchases, expenses, inventory, deviceSessions]
  );

  const filteredEvents = useMemo(
    () =>
      filterActivityFeed(allEvents, {
        category,
        search,
        startDate,
        endDate,
      }),
    [allEvents, category, search, startDate, endDate]
  );

  const totals = useMemo(() => {
    let inflows = 0;
    let outflows = 0;
    for (const ev of filteredEvents) {
      if (ev.amount === null) continue;
      if (ev.amountDirection === 'inflow') inflows += ev.amount;
      else if (ev.amountDirection === 'outflow') outflows += ev.amount;
    }
    return { inflows, outflows };
  }, [filteredEvents]);

  const hasActiveFilter =
    category !== 'all' || search.trim() !== '' || startDate !== '' || endDate !== '';

  const resetFilters = () => {
    setCategory('all');
    setSearch('');
    setStartDate('');
    setEndDate('');
  };

  const activityHeaders = [
    'Date',
    'Category',
    'Title',
    'Details',
    'Reference',
    'Operator',
    'Status',
    'Amount (ETB)',
  ];

  const handleExportExcel = () => {
    downloadExcelWorkbook({
      filename: 'cimen-activities-log.xlsx',
      sheetName: 'Activities',
      headers: activityHeaders,
      rows: filteredEvents.map((ev) => [
        ev.date,
        ev.categoryLabel,
        ev.title,
        ev.description,
        ev.reference,
        ev.actor,
        ev.statusLabel,
        ev.amount === null
          ? ''
          : ev.amountDirection === 'outflow'
            ? -ev.amount
            : ev.amount,
      ]),
    });
  };

  const handleExportPdf = () => {
    downloadTablePdf({
      filename: 'cimen-activities-log.pdf',
      title: 'Activities & Audit Stream',
      subtitle: `${filteredEvents.length} recorded activities`,
      summaryItems: [
        { label: 'Inflows', value: formatMoney(totals.inflows, workspace.currency) },
        { label: 'Outflows', value: formatMoney(totals.outflows, workspace.currency) },
      ],
      headers: ['Date', 'Category', 'Title', 'Details', 'Operator', 'Status', 'Amount'],
      rows: filteredEvents.map((ev) => [
        ev.date,
        ev.categoryLabel,
        ev.title,
        ev.description,
        ev.actor,
        ev.statusLabel,
        ev.amount === null
          ? '—'
          : `${ev.amountDirection === 'outflow' ? '-' : ''}${formatMoney(ev.amount, workspace.currency)}`,
      ]),
      rightAlignedColumns: [6],
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#373A40]">
            Activities &amp; Audit Stream
          </h1>
          <p className="text-sm text-[#686D76]">
            Chronological log of synced sales, credit collections, COGS &amp; non-COGS purchases, expenses, inventory updates, and device sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3.5 py-2 text-xs font-medium bg-white border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="px-3.5 py-2 text-xs font-medium bg-[#373A40] text-white hover:bg-[#2a2d32] rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Category Tabs + Search / Date Filters */}
      <div className="bg-white border border-[#D6D8DC] rounded-lg p-4 space-y-4">
        <div
          role="group"
          aria-label="Filter activities by category"
          className="flex flex-wrap items-center gap-1 p-1 bg-[#EEEEEE] rounded-md"
        >
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                category === tab.id
                  ? 'bg-[#373A40] text-white'
                  : 'text-[#686D76] hover:text-[#373A40]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-6">
            <label
              htmlFor="activity-search"
              className="block text-xs font-medium text-[#373A40] mb-1"
            >
              Search Activity, Customer, Supplier, or Reference
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#686D76] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="activity-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search receipt, customer, supplier, payee, staff..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#D6D8DC] rounded-md bg-white focus:outline-none focus:border-[#373A40]"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="activity-start-date"
              className="block text-xs font-medium text-[#373A40] mb-1"
            >
              From Date
            </label>
            <input
              id="activity-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-[#D6D8DC] rounded-md bg-white"
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="activity-end-date"
              className="block text-xs font-medium text-[#373A40] mb-1"
            >
              To Date
            </label>
            <input
              id="activity-end-date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-[#D6D8DC] rounded-md bg-white"
            />
          </div>

          <div className="md:col-span-2 flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasActiveFilter}
              className="w-full px-3 py-2 text-xs font-medium border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] disabled:opacity-40 rounded-md transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear Filters</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filtered Summary Strip */}
      <div className="bg-white border border-[#D6D8DC] rounded-lg grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#EEEEEE]">
        <div className="p-4">
          <div className="text-xs text-[#686D76]">Matching Activities</div>
          <div className="text-lg font-semibold text-[#373A40] tabular-nums mt-0.5">
            {filteredEvents.length}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#686D76]">Sales &amp; Credit Inflows</div>
          <div className="text-lg font-semibold text-emerald-800 tabular-nums mt-0.5">
            {formatMoney(totals.inflows, workspace.currency)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#686D76]">Purchases &amp; Expense Outflows</div>
          <div className="text-lg font-semibold text-[#373A40] tabular-nums mt-0.5">
            {formatMoney(totals.outflows, workspace.currency)}
          </div>
        </div>
      </div>

      {/* Activities Table */}
      <div className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
        {filteredEvents.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#686D76]">
              No activities match your current filter selection.
            </p>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 text-xs font-medium bg-[#373A40] text-white rounded-md hover:bg-[#2a2d32]"
              >
                Clear All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-[#D6D8DC] text-xs font-medium text-[#686D76]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Activity &amp; Details</th>
                  <th className="py-3 px-4">Operator</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEEEEE]">
                {filteredEvents.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#FAFAFA]">
                    <td className="py-3 px-4 font-mono text-xs text-[#686D76] whitespace-nowrap tabular-nums">
                      {ev.date}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#373A40] whitespace-nowrap">
                      {ev.categoryLabel}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#373A40]">{ev.title}</div>
                      <div className="text-xs text-[#686D76]">
                        {ev.description}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#373A40] whitespace-nowrap">
                      {ev.actor}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          ev.statusLabel === 'Revoked' ||
                          ev.statusLabel === 'Out of Stock' ||
                          ev.statusLabel === 'Unpaid Credit'
                            ? 'text-red-700 font-medium'
                            : ev.statusLabel === 'Paid' ||
                                ev.statusLabel === 'Collected' ||
                                ev.statusLabel === 'Active' ||
                                ev.statusLabel === 'COGS Stocked'
                              ? 'text-emerald-800 font-medium'
                              : 'text-[#686D76] font-medium'
                        }
                      >
                        {ev.statusLabel}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs whitespace-nowrap tabular-nums">
                      {ev.amount === null ? (
                        <span className="text-[#686D76]">&mdash;</span>
                      ) : (
                        <span
                          className={
                            ev.amountDirection === 'inflow'
                              ? 'text-emerald-800 font-medium'
                              : ev.amountDirection === 'outflow'
                                ? 'text-[#373A40] font-medium'
                                : 'text-[#686D76]'
                          }
                        >
                          {ev.amountDirection === 'outflow' ? '-' : ''}
                          {formatMoney(ev.amount, workspace.currency)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onNavigate(ev.targetSection)}
                        aria-label={`Open ${ev.title}`}
                        className="px-2.5 py-1 text-xs font-medium border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
