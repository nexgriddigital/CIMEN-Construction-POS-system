import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, FileText, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { usePosStore } from '../context/PosStoreContext';
import {
  InventoryItem,
  MATERIAL_CATEGORIES,
  MATERIAL_UNITS,
} from '../types/pos';
import { downloadExcelWorkbook, downloadTablePdf } from '../utils/documentExport';
import { buildInventoryValuation, formatMoney } from '../utils/posMath';
import { BulkImportInventoryModal } from './BulkImportInventoryModal';

interface ItemFormState {
  id?: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  quantity: string;
  reorderLevel: string;
  costPrice: string;
  sellingPrice: string;
  supplier: string;
}

const EMPTY_FORM: ItemFormState = {
  sku: '',
  name: '',
  category: MATERIAL_CATEGORIES[0],
  unit: MATERIAL_UNITS[0],
  quantity: '0',
  reorderLevel: '10',
  costPrice: '',
  sellingPrice: '',
  supplier: '',
};

export function InventoryView() {
  const { inventory, saveInventoryItem, deleteInventoryItem, workspace } = usePosStore();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [form, setForm] = useState<ItemFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const valuation = useMemo(
    () => buildInventoryValuation(inventory, workspace.vatRate),
    [inventory, workspace.vatRate]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (stockFilter === 'out' && item.quantity > 0) return false;
      if (stockFilter === 'low' && (item.quantity <= 0 || item.quantity > item.reorderLevel)) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.supplier.toLowerCase().includes(q)
      );
    });
  }, [inventory, search, categoryFilter, stockFilter]);

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: InventoryItem) => {
    setForm({
      id: item.id,
      sku: item.sku,
      name: item.name,
      category: item.category,
      unit: item.unit,
      quantity: String(item.quantity),
      reorderLevel: String(item.reorderLevel),
      costPrice: String(item.costPrice),
      sellingPrice: String(item.sellingPrice),
      supplier: item.supplier || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.sku.trim() || !form.name.trim()) {
      setFormError('SKU and Material Name are required.');
      return;
    }
    const qty = Number(form.quantity);
    const reorder = Number(form.reorderLevel);
    const cost = Number(form.costPrice);
    const sell = Number(form.sellingPrice);

    if (
      Number.isNaN(qty) || qty < 0 ||
      Number.isNaN(reorder) || reorder < 0 ||
      Number.isNaN(cost) || cost < 0 ||
      Number.isNaN(sell) || sell < 0
    ) {
      setFormError('Quantities and prices must be valid non-negative numbers.');
      return;
    }

    setSaving(true);
    try {
      await saveInventoryItem({
        id: form.id,
        sku: form.sku.trim().toUpperCase(),
        name: form.name.trim(),
        category: form.category,
        unit: form.unit,
        quantity: qty,
        reorderLevel: reorder,
        costPrice: cost,
        sellingPrice: sell,
        supplier: form.supplier.trim(),
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#373A40]">
            Inventory Management
          </h1>
          <p className="text-sm text-[#686D76]">
            Track construction material quantities, unit cost prices, and 15% VAT selling prices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() =>
              downloadExcelWorkbook({
                filename: 'cimen-inventory-stock.xlsx',
                sheetName: 'Inventory',
                headers: ['sku', 'name', 'category', 'unit', 'quantity', 'reorderLevel', 'costPrice', 'sellingPrice', 'supplier'],
                rows: filtered.map((item) => [
                  item.sku,
                  item.name,
                  item.category,
                  item.unit,
                  item.quantity,
                  item.reorderLevel,
                  item.costPrice,
                  item.sellingPrice,
                  item.supplier || '',
                ]),
              })
            }
            className="px-3 py-2 text-xs font-medium bg-white border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadTablePdf({
                filename: 'cimen-inventory-stock.pdf',
                title: 'Inventory Stock List',
                subtitle: `${filtered.length} SKUs shown · Selling prices shown Excl. 15% VAT`,
                headers: ['sku', 'name', 'category', 'unit', 'quantity', 'reorderLevel', 'costPrice', 'sellingPrice', 'supplier'],
                rows: filtered.map((item) => [
                  item.sku,
                  item.name,
                  item.category,
                  item.unit,
                  item.quantity,
                  item.reorderLevel,
                  item.costPrice,
                  item.sellingPrice,
                  item.supplier || '',
                ]),
                rightAlignedColumns: [4, 5, 6, 7],
              })
            }
            className="px-3 py-2 text-xs font-medium bg-white border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export PDF</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setImportNotice(null);
              setBulkModalOpen(true);
            }}
            className="px-3 py-2 text-xs font-medium bg-white border border-[#D6D8DC] text-[#373A40] hover:bg-[#EEEEEE] rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Bulk Import</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 text-xs font-medium bg-[#373A40] text-white hover:bg-[#2a2d32] rounded-md transition-colors flex items-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Material</span>
          </button>
        </div>
      </div>

      {importNotice && (
        <div
          role="status"
          className="p-3 text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-md flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{importNotice}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss import notice"
            onClick={() => setImportNotice(null)}
            className="text-emerald-800 hover:text-emerald-950 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
          <div className="text-xs text-[#686D76]">Active SKUs</div>
          <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
            {valuation.skuCount}
          </div>
        </div>
        <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
          <div className="text-xs text-[#686D76]">Inventory Cost Value</div>
          <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
            {formatMoney(valuation.costValue)}
          </div>
        </div>
        <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
          <div className="text-xs text-[#686D76]">Inventory Sales Value (Excl. VAT)</div>
          <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
            {formatMoney(valuation.salesValueExVat)}
          </div>
        </div>
        <div className="bg-white border border-[#D6D8DC] rounded-lg p-4">
          <div className="text-xs text-[#686D76]">Low / Out of Stock Alerts</div>
          <div className="text-xl font-semibold font-mono text-[#373A40] mt-1 tabular-nums">
            {valuation.lowStockCount + valuation.outOfStockCount}
          </div>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
        <div className="p-4 border-b border-[#EEEEEE] flex flex-col md:flex-row gap-3 justify-between">
          <div className="flex flex-col sm:flex-row gap-3 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 text-[#686D76] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <label htmlFor="inv-search" className="sr-only">
                Search inventory
              </label>
              <input
                id="inv-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU, material, or supplier..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#D6D8DC] rounded-md focus:outline-none focus:border-[#373A40]"
              />
            </div>

            <label htmlFor="inv-category" className="sr-only">
              Category filter
            </label>
            <select
              id="inv-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-[#D6D8DC] rounded-md bg-white"
            >
              <option value="All">All Categories</option>
              {MATERIAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#EEEEEE] rounded-md self-start">
            {(['all', 'low', 'out'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setStockFilter(mode)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  stockFilter === mode
                    ? 'bg-white text-[#373A40]'
                    : 'text-[#686D76] hover:text-[#373A40]'
                }`}
              >
                {mode === 'all' ? 'All Stock' : mode === 'low' ? 'Low Stock' : 'Out of Stock'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F8F9FA] border-b border-[#D6D8DC] text-xs font-medium text-[#686D76]">
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4">Material</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Stock Qty</th>
                <th className="py-3 px-4 text-right">Cost Price</th>
                <th className="py-3 px-4 text-right">Selling (Excl. VAT)</th>
                <th className="py-3 px-4 text-right">Selling (Incl. 15% VAT)</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEEEEE]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-[#686D76]">
                    No inventory items found.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isOut = item.quantity <= 0;
                  const isLow = !isOut && item.quantity <= item.reorderLevel;
                  const inclVat = item.sellingPrice * (1 + workspace.vatRate);
                  return (
                    <tr key={item.id} className="hover:bg-[#FAFAFA]">
                      <td className="py-3 px-4 font-mono text-xs text-[#686D76] whitespace-nowrap">
                        {item.sku}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#373A40]">{item.name}</div>
                        {item.supplier && (
                          <div className="text-xs text-[#686D76]">{item.supplier}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#686D76] whitespace-nowrap">
                        {item.category}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            isOut
                              ? 'text-red-700 font-semibold'
                              : isLow
                              ? 'text-amber-700 font-semibold'
                              : 'text-[#373A40]'
                          }
                        >
                          {item.quantity} {item.unit}
                        </span>
                        {isOut && (
                          <div className="text-[11px] text-red-700">Out of stock</div>
                        )}
                        {isLow && (
                          <div className="text-[11px] text-amber-700">
                            Reorder at {item.reorderLevel}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#686D76] whitespace-nowrap">
                        {formatMoney(item.costPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#373A40] whitespace-nowrap">
                        {formatMoney(item.sellingPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#373A40] whitespace-nowrap">
                        {formatMoney(inclVat)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Edit ${item.name}`}
                            onClick={() => openEditModal(item)}
                            className="p-1.5 text-[#686D76] hover:text-[#373A40] hover:bg-[#EEEEEE] rounded"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${item.name}`}
                            onClick={() => void deleteInventoryItem(item.id)}
                            className="p-1.5 text-[#686D76] hover:text-red-700 hover:bg-red-50 rounded"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Material Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="inv-modal-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#D6D8DC] rounded-lg max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#EEEEEE] pb-3">
              <h2 id="inv-modal-title" className="text-base font-semibold text-[#373A40]">
                {form.id ? 'Edit Construction Material' : 'Add Construction Material'}
              </h2>
              <button
                type="button"
                aria-label="Close material modal"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#686D76] hover:text-[#373A40]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div role="alert" className="p-3 text-xs bg-red-50 border border-red-200 text-red-800 rounded-md">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mat-sku" className="block text-xs font-medium text-[#373A40] mb-1">
                    SKU Code *
                  </label>
                  <input
                    id="mat-sku"
                    type="text"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder="CEM-OPC-50"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#D6D8DC] rounded-md"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="mat-category" className="block text-xs font-medium text-[#373A40] mb-1">
                    Category
                  </label>
                  <select
                    id="mat-category"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md bg-white"
                  >
                    {MATERIAL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="mat-name" className="block text-xs font-medium text-[#373A40] mb-1">
                  Material Name *
                </label>
                <input
                  id="mat-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. OPC Cement 50kg Bag"
                  className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="mat-unit" className="block text-xs font-medium text-[#373A40] mb-1">
                    Unit
                  </label>
                  <select
                    id="mat-unit"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md bg-white"
                  >
                    {MATERIAL_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="mat-qty" className="block text-xs font-medium text-[#373A40] mb-1">
                    Stock Quantity *
                  </label>
                  <input
                    id="mat-qty"
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#D6D8DC] rounded-md tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="mat-reorder" className="block text-xs font-medium text-[#373A40] mb-1">
                    Reorder Level *
                  </label>
                  <input
                    id="mat-reorder"
                    type="number"
                    min={0}
                    step="1"
                    value={form.reorderLevel}
                    onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#D6D8DC] rounded-md tabular-nums"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mat-cost" className="block text-xs font-medium text-[#373A40] mb-1">
                    Unit Cost Price (ETB) *
                  </label>
                  <input
                    id="mat-cost"
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.costPrice}
                    onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#D6D8DC] rounded-md tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="mat-sell" className="block text-xs font-medium text-[#373A40] mb-1">
                    Selling Price Excl. VAT (ETB) *
                  </label>
                  <input
                    id="mat-sell"
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.sellingPrice}
                    onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#D6D8DC] rounded-md tabular-nums"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="mat-supplier" className="block text-xs font-medium text-[#373A40] mb-1">
                  Primary Supplier
                </label>
                <input
                  id="mat-supplier"
                  type="text"
                  value={form.supplier}
                  onChange={(e) => setForm({ ...form, supplier: e.target.value })}
                  placeholder="e.g. Derba Midroc Cement"
                  className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium border border-[#D6D8DC] rounded-md hover:bg-[#EEEEEE]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium bg-[#373A40] text-white rounded-md hover:bg-[#2a2d32] disabled:opacity-50"
                >
                  {saving ? 'Saving...' : form.id ? 'Save Changes' : 'Create Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <BulkImportInventoryModal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        onImportSuccess={({ created, updated }) => {
          const parts: string[] = [];
          if (created > 0) parts.push(`${created} created`);
          if (updated > 0) parts.push(`${updated} updated`);
          setImportNotice(
            `Bulk import complete (${parts.join(', ')}).`
          );
        }}
      />
    </div>
  );
}
