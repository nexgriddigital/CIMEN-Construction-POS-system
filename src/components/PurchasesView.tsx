import React, { useState } from 'react';
import { PackagePlus, Plus, Trash2 } from 'lucide-react';
import { usePosStore } from '../context/PosStoreContext';
import { PurchaseLineItem } from '../types/pos';
import { formatMoney, roundMoney, todayIsoDate } from '../utils/posMath';

interface DraftPurchaseLine {
  itemId: string;
  quantity: string;
  unitCost: string;
}

export function PurchasesView() {
  const { inventory, purchases, recordPurchase, workspace } = usePosStore();

  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayIsoDate);
  const [isCogs, setIsCogs] = useState(true);
  const [includeVat, setIncludeVat] = useState(true);
  const [notes, setNotes] = useState('');

  // COGS lines
  const [lines, setLines] = useState<DraftPurchaseLine[]>(() => [
    { itemId: inventory[0]?.id ?? '', quantity: '10', unitCost: String(inventory[0]?.costPrice ?? 0) },
  ]);

  // Non-COGS single entry
  const [nonCogsDesc, setNonCogsDesc] = useState('');
  const [nonCogsAmount, setNonCogsAmount] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const addCogsLine = () => {
    const first = inventory[0];
    setLines((prev) => [
      ...prev,
      { itemId: first?.id ?? '', quantity: '1', unitCost: String(first?.costPrice ?? 0) },
    ]);
  };

  const removeCogsLine = (index: number) => {
    setLines((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateLineItem = (index: number, nextItemId: string) => {
    const found = inventory.find((i) => i.id === nextItemId);
    setLines((prev) =>
      prev.map((line, idx) =>
        idx === index
          ? {
              ...line,
              itemId: nextItemId,
              unitCost: found ? String(found.costPrice) : line.unitCost,
            }
          : line
      )
    );
  };

  const computedSubtotal = isCogs
    ? roundMoney(
        lines.reduce((sum, l) => {
          const q = Number(l.quantity) || 0;
          const c = Number(l.unitCost) || 0;
          return sum + q * c;
        }, 0)
      )
    : roundMoney(Number(nonCogsAmount) || 0);

  const computedVat = includeVat ? roundMoney(computedSubtotal * workspace.vatRate) : 0;
  const computedTotal = roundMoney(computedSubtotal + computedVat);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!invoiceNumber.trim() || !supplierName.trim()) {
      setError('Invoice number and supplier name are required.');
      return;
    }

    let purchaseItems: PurchaseLineItem[] = [];

    if (isCogs) {
      if (lines.length === 0) {
        setError('Add at least one inventory material for a COGS purchase.');
        return;
      }
      for (const l of lines) {
        const inv = inventory.find((i) => i.id === l.itemId);
        const qty = Number(l.quantity);
        const cost = Number(l.unitCost);
        if (!inv) {
          setError('Please select a valid inventory item on each row.');
          return;
        }
        if (Number.isNaN(qty) || qty <= 0 || Number.isNaN(cost) || cost < 0) {
          setError(`Enter a valid positive quantity and unit cost for ${inv.name}.`);
          return;
        }
        purchaseItems.push({
          itemId: inv.id,
          sku: inv.sku,
          name: inv.name,
          unit: inv.unit,
          quantity: qty,
          unitCost: cost,
          lineTotal: roundMoney(qty * cost),
        });
      }
    } else {
      const amt = Number(nonCogsAmount);
      if (!nonCogsDesc.trim() || Number.isNaN(amt) || amt <= 0) {
        setError('Enter a description and valid amount for this Non-COGS purchase.');
        return;
      }
      purchaseItems = [
        {
          itemId: 'non-cogs',
          sku: 'NON-COGS',
          name: nonCogsDesc.trim(),
          unit: 'Lot',
          quantity: 1,
          unitCost: amt,
          lineTotal: amt,
        },
      ];
    }

    setSubmitting(true);
    try {
      await recordPurchase({
        invoiceNumber: invoiceNumber.trim(),
        supplierName: supplierName.trim(),
        isCogs,
        items: purchaseItems,
        subtotal: computedSubtotal,
        vatAmount: computedVat,
        totalAmount: computedTotal,
        notes: notes.trim() || undefined,
        purchaseDate,
      });

      setInvoiceNumber('');
      setSupplierName('');
      setNonCogsDesc('');
      setNonCogsAmount('');
      setNotes('');
      setSuccessMsg(
        isCogs
          ? 'COGS purchase recorded and inventory quantities updated.'
          : 'Non-COGS purchase recorded (inventory quantities unchanged).'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#373A40]">
          Purchases &amp; Stock Receiving
        </h1>
        <p className="text-sm text-[#686D76]">
          Record supplier purchases. Purchases marked as COGS automatically add stock to inventory; Non-COGS purchases do not modify inventory.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 bg-white border border-[#D6D8DC] rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-[#EEEEEE] pb-3">
            <PackagePlus className="w-4 h-4 text-[#373A40]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#373A40]">
              Record New Purchase
            </h2>
          </div>

          {error && (
            <div role="alert" className="p-3 text-xs bg-red-50 border border-red-200 text-red-800 rounded-md">
              {error}
            </div>
          )}
          {successMsg && (
            <div role="status" className="p-3 text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-md">
              {successMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="pur-inv-no" className="block text-xs font-medium text-[#373A40] mb-1">
                Invoice / PO No. *
              </label>
              <input
                id="pur-inv-no"
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="PO-2026-091"
                className="w-full px-3 py-2 text-xs font-mono border border-[#D6D8DC] rounded-md"
                required
              />
            </div>
            <div>
              <label htmlFor="pur-date" className="block text-xs font-medium text-[#373A40] mb-1">
                Purchase Date *
              </label>
              <input
                id="pur-date"
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-[#D6D8DC] rounded-md"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="pur-supplier" className="block text-xs font-medium text-[#373A40] mb-1">
              Supplier Name *
            </label>
            <input
              id="pur-supplier"
              type="text"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              placeholder="e.g. Derba Midroc Cement"
              className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md"
              required
            />
          </div>

          {/* COGS Accounting Toggle */}
          <div className="p-3.5 bg-[#EEEEEE] rounded-md space-y-2">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isCogs}
                onChange={(e) => setIsCogs(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#373A40]"
              />
              <div>
                <div className="text-xs font-semibold text-[#373A40]">
                  Record as COGS (Add to Inventory)
                </div>
                <div className="text-xs text-[#686D76]">
                  {isCogs
                    ? 'Stock quantities and cost prices will be added to Inventory.'
                    : 'Non-COGS purchase: logged in Purchase Report without modifying inventory stock.'}
                </div>
              </div>
            </label>
          </div>

          {isCogs ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#373A40]">
                  Inventory Items Received
                </span>
                <button
                  type="button"
                  onClick={addCogsLine}
                  className="text-xs font-medium text-[#373A40] hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Row</span>
                </button>
              </div>

              {lines.map((line, index) => (
                <div key={index} className="p-3 border border-[#D6D8DC] rounded-md space-y-2">
                  <div className="flex items-center gap-2">
                    <label htmlFor={`pur-item-${index}`} className="sr-only">
                      Material row {index + 1}
                    </label>
                    <select
                      id={`pur-item-${index}`}
                      value={line.itemId}
                      onChange={(e) => updateLineItem(index, e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs border border-[#D6D8DC] rounded bg-white"
                    >
                      <option value="">Select inventory material...</option>
                      {inventory.map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          {inv.sku} — {inv.name} ({inv.unit})
                        </option>
                      ))}
                    </select>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove purchase line ${index + 1}`}
                        onClick={() => removeCogsLine(index)}
                        className="p-1 text-[#686D76] hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor={`pur-qty-${index}`} className="block text-[11px] text-[#686D76] mb-0.5">
                        Quantity Added
                      </label>
                      <input
                        id={`pur-qty-${index}`}
                        type="number"
                        min={0.01}
                        step="0.01"
                        value={line.quantity}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l, idx) =>
                              idx === index ? { ...l, quantity: e.target.value } : l
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#D6D8DC] rounded tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor={`pur-cost-${index}`} className="block text-[11px] text-[#686D76] mb-0.5">
                        Unit Cost (ETB)
                      </label>
                      <input
                        id={`pur-cost-${index}`}
                        type="number"
                        min={0}
                        step="0.01"
                        value={line.unitCost}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l, idx) =>
                              idx === index ? { ...l, unitCost: e.target.value } : l
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#D6D8DC] rounded tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label htmlFor="pur-noncogs-desc" className="block text-xs font-medium text-[#373A40] mb-1">
                  Item / Service Purchased *
                </label>
                <input
                  id="pur-noncogs-desc"
                  type="text"
                  value={nonCogsDesc}
                  onChange={(e) => setNonCogsDesc(e.target.value)}
                  placeholder="e.g. Site safety helmets & tools"
                  className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md"
                  required
                />
              </div>
              <div>
                <label htmlFor="pur-noncogs-amt" className="block text-xs font-medium text-[#373A40] mb-1">
                  Subtotal Amount Excl. VAT (ETB) *
                </label>
                <input
                  id="pur-noncogs-amt"
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={nonCogsAmount}
                  onChange={(e) => setNonCogsAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D6D8DC] rounded-md tabular-nums"
                  required
                />
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-[#373A40]">
            <input
              type="checkbox"
              checked={includeVat}
              onChange={(e) => setIncludeVat(e.target.checked)}
              className="h-4 w-4 accent-[#373A40]"
            />
            <span>Include 15% Input VAT</span>
          </label>

          <div>
            <label htmlFor="pur-notes" className="block text-xs font-medium text-[#373A40] mb-1">
              Notes
            </label>
            <input
              id="pur-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery note or payment details..."
              className="w-full px-3 py-2 text-xs border border-[#D6D8DC] rounded-md"
            />
          </div>

          <div className="bg-[#EEEEEE] rounded-md p-3 space-y-1 text-xs tabular-nums">
            <div className="flex justify-between text-[#686D76]">
              <span>Subtotal</span>
              <span className="font-mono text-[#373A40]">{formatMoney(computedSubtotal)}</span>
            </div>
            <div className="flex justify-between text-[#686D76]">
              <span>Input VAT (15%)</span>
              <span className="font-mono text-[#373A40]">{formatMoney(computedVat)}</span>
            </div>
            <div className="flex justify-between font-semibold text-sm text-[#373A40] pt-1 border-t border-[#D6D8DC]">
              <span>Total Purchase</span>
              <span className="font-mono">{formatMoney(computedTotal)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 bg-[#373A40] hover:bg-[#2a2d32] disabled:opacity-50 text-white text-xs font-medium rounded-md transition-colors"
          >
            {submitting
              ? 'Recording Purchase...'
              : isCogs
              ? 'Record COGS Purchase & Add to Inventory'
              : 'Record Non-COGS Purchase'}
          </button>
        </form>

        {/* Purchase Ledger */}
        <div className="xl:col-span-7 bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EEEEEE] flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#373A40]">
              Purchase Ledger ({purchases.length})
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-[#D6D8DC] text-xs font-medium text-[#686D76]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Invoice / Supplier</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Items</th>
                  <th className="py-3 px-4 text-right">Total (Incl. VAT)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEEEEE]">
                {purchases.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-[#686D76]">
                      No purchases recorded yet.
                    </td>
                  </tr>
                ) : (
                  purchases.map((pur) => (
                    <tr key={pur.id} className="hover:bg-[#FAFAFA]">
                      <td className="py-3 px-4 font-mono text-xs text-[#686D76] whitespace-nowrap">
                        {pur.purchaseDate}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono text-xs text-[#686D76]">
                          {pur.invoiceNumber}
                        </div>
                        <div className="font-medium text-[#373A40]">{pur.supplierName}</div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {pur.isCogs ? (
                          <span className="font-medium text-emerald-800">
                            COGS · Added to Stock
                          </span>
                        ) : (
                          <span className="text-[#686D76]">Non-COGS Expense</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#686D76]">
                        {pur.items.map((i) => `${i.name} (${i.quantity} ${i.unit})`).join(', ')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#373A40] whitespace-nowrap">
                        {formatMoney(pur.totalAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
