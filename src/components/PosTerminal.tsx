import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { usePosStore } from '../context/PosStoreContext';
import { InventoryItem, MATERIAL_CATEGORIES, SaleRecord } from '../types/pos';
import { downloadSaleReceiptPdf } from '../utils/documentExport';
import {
  calculateCartTotals,
  extractNearbyStoreProfiles,
  formatMoney,
  todayIsoDate,
  validateSaleCheckoutInput,
} from '../utils/posMath';

interface CartEntry {
  item: InventoryItem;
  quantity: number;
}

export function PosTerminal() {
  const { inventory, sales, recordSale, workspace } = usePosStore();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [cart, setCart] = useState<Record<string, number>>({});

  // Checkout state
  const [saleType, setSaleType] = useState<'cash' | 'credit'>('cash');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerSite, setCustomerSite] = useState('');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [initialDeposit, setInitialDeposit] = useState('0');
  const [saleDate, setSaleDate] = useState(todayIsoDate);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [receiptSale, setReceiptSale] = useState<SaleRecord | null>(null);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [inventory, search, categoryFilter]);

  const cartLines: CartEntry[] = useMemo(() => {
    const entries: CartEntry[] = [];
    for (const [itemId, qty] of Object.entries(cart)) {
      if (qty <= 0) continue;
      const item = inventory.find((i) => i.id === itemId);
      if (item) entries.push({ item, quantity: qty });
    }
    return entries;
  }, [cart, inventory]);

  const totals = useMemo(() => calculateCartTotals(cartLines, workspace.vatRate), [cartLines, workspace.vatRate]);
  const nearbyStoreProfiles = useMemo(() => extractNearbyStoreProfiles(sales), [sales]);

  const handleStoreNameChange = (value: string) => {
    setCustomerName(value);
    if (saleType === 'credit') {
      const matched = nearbyStoreProfiles.find(
        (store) => store.name.toLowerCase() === value.trim().toLowerCase()
      );
      if (matched) {
        if (matched.phone && !customerPhone.trim()) setCustomerPhone(matched.phone);
        if (matched.location && !customerSite.trim()) setCustomerSite(matched.location);
      }
    }
  };

  const addToCart = (item: InventoryItem) => {
    setCheckoutError(null);
    if (item.quantity <= 0) {
      setCheckoutError(`${item.name} is out of stock.`);
      return;
    }
    setCart((prev) => {
      const current = prev[item.id] ?? 0;
      if (current + 1 > item.quantity) {
        setCheckoutError(`Maximum available stock reached for ${item.name} (${item.quantity} ${item.unit}).`);
        return prev;
      }
      return { ...prev, [item.id]: current + 1 };
    });
  };

  const setCartQuantity = (item: InventoryItem, nextQty: number) => {
    setCheckoutError(null);
    if (Number.isNaN(nextQty) || nextQty <= 0) {
      setCart((prev) => {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      });
      return;
    }
    if (nextQty > item.quantity) {
      setCheckoutError(`Only ${item.quantity} ${item.unit} of ${item.name} in stock.`);
      return;
    }
    setCart((prev) => ({ ...prev, [item.id]: nextQty }));
  };

  const clearCart = () => {
    setCart({});
    setCheckoutError(null);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    const depositNum = saleType === 'credit' ? Math.max(0, Number(initialDeposit) || 0) : totals.totalAmount;
    const validation = validateSaleCheckoutInput({
      saleType,
      lineCount: totals.lines.length,
      totalAmount: totals.totalAmount,
      initialDeposit: depositNum,
      customerName,
      customerPhone,
      customerSite,
      dueDate,
    });
    if (!validation.ok) {
      setCheckoutError(validation.error);
      return;
    }

    setSubmitting(true);
    try {
      const res = await recordSale({
        saleType,
        items: totals.lines,
        subtotal: totals.subtotal,
        vatAmount: totals.vatAmount,
        totalAmount: totals.totalAmount,
        costTotal: totals.costTotal,
        paymentMethod: saleType === 'credit' ? 'Credit' : paymentMethod,
        initialDeposit: depositNum,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        customerSite: customerSite.trim() || undefined,
        dueDate: saleType === 'credit' ? dueDate : undefined,
        saleDate,
      });

      if (!res.ok) {
        setCheckoutError(res.error);
        return;
      }

      setCart({});
      setCustomerName('');
      setCustomerPhone('');
      setCustomerSite('');
      setInitialDeposit('0');
      setReceiptSale(res.sale);
    } finally {
      setSubmitting(false);
    }
  };

  const depositNum = Math.max(0, Number(initialDeposit) || 0);
  const creditBalancePreview = Math.max(0, totals.totalAmount - depositNum);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#373A40]">
            POS Sales Terminal
          </h1>
          <p className="text-sm text-[#686D76]">
            Select construction materials to bill with 15% VAT and automatically deduct from inventory.
          </p>
        </div>
        <div className="text-xs font-mono text-[#686D76] tabular-nums">
          Today: {todayIsoDate()} · Recorded Sales: {sales.length}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Material Catalog */}
        <div className="xl:col-span-7 bg-white border border-[#D6D8DC] rounded-lg p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-[#686D76] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <label htmlFor="pos-search" className="sr-only">
                Search construction materials
              </label>
              <input
                id="pos-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by material name or SKU..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#D6D8DC] rounded-md text-[#373A40] focus:outline-none focus:border-[#373A40]"
              />
            </div>

            <label htmlFor="pos-category" className="sr-only">
              Filter by category
            </label>
            <select
              id="pos-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-[#D6D8DC] rounded-md text-[#373A40] focus:outline-none focus:border-[#373A40]"
            >
              <option value="All">All Categories</option>
              {MATERIAL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {filteredItems.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#686D76]">
              No construction materials match your filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredItems.map((item) => {
                const inCart = cart[item.id] ?? 0;
                const outOfStock = item.quantity <= 0;
                const lowStock = !outOfStock && item.quantity <= item.reorderLevel;
                const inclVat = item.sellingPrice * (1 + workspace.vatRate);
                return (
                  <div
                    key={item.id}
                    className="border border-[#D6D8DC] rounded-md p-4 flex flex-col justify-between gap-3 bg-white hover:border-[#686D76] transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#686D76]">
                        <span className="font-mono">{item.sku}</span>
                        <span>{item.category}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-[#373A40] leading-snug">
                        {item.name}
                      </h3>
                      <div className="text-xs text-[#686D76] flex items-center gap-2">
                        <span
                          className={`font-medium tabular-nums ${
                            outOfStock
                              ? 'text-red-700'
                              : lowStock
                              ? 'text-amber-700'
                              : 'text-[#373A40]'
                          }`}
                        >
                          Stock: {item.quantity} {item.unit}
                        </span>
                        {outOfStock && <span className="text-red-700">· Out of stock</span>}
                        {lowStock && <span className="text-amber-700">· Low stock</span>}
                      </div>
                    </div>

                    <div className="flex items-end justify-between gap-2 pt-2 border-t border-[#EEEEEE]">
                      <div className="tabular-nums">
                        <div className="text-sm font-semibold font-mono text-[#373A40]">
                          {formatMoney(item.sellingPrice)}
                        </div>
                        <div className="text-xs font-mono text-[#686D76] whitespace-nowrap">
                          Incl. VAT: {formatMoney(inclVat)}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={() => addToCart(item)}
                        aria-label={`Add ${item.name} to cart`}
                        className="px-3 py-1.5 text-xs font-medium bg-[#373A40] text-white hover:bg-[#2a2d32] disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        {inCart > 0 ? `Add (${inCart})` : 'Add to Cart'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Active Cart & 15% VAT Checkout */}
        <div className="xl:col-span-5 bg-white border border-[#D6D8DC] rounded-lg p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-[#EEEEEE] pb-3">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-[#373A40]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#373A40]">
                Current Order ({cartLines.length})
              </h2>
            </div>
            {cartLines.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="text-xs font-medium text-[#686D76] hover:text-[#373A40]"
              >
                Clear Cart
              </button>
            )}
          </div>

          {cartLines.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#686D76] border border-dashed border-[#D6D8DC] rounded-md">
              Select materials from the catalog to begin billing.
            </div>
          ) : (
            <div className="divide-y divide-[#EEEEEE] max-h-72 overflow-y-auto pr-1">
              {cartLines.map(({ item, quantity }) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[#373A40] truncate">
                      {item.name}
                    </div>
                    <div className="text-xs font-mono text-[#686D76] tabular-nums">
                      {formatMoney(item.sellingPrice)} / {item.unit}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label={`Decrease quantity for ${item.name}`}
                      onClick={() => setCartQuantity(item, quantity - 1)}
                      className="p-1.5 border border-[#D6D8DC] rounded hover:bg-[#EEEEEE]"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={item.quantity}
                      aria-label={`Quantity for ${item.name}`}
                      value={quantity}
                      onChange={(e) => setCartQuantity(item, Number(e.target.value))}
                      className="w-14 text-center py-1 text-xs font-mono border border-[#D6D8DC] rounded tabular-nums"
                    />
                    <button
                      type="button"
                      aria-label={`Increase quantity for ${item.name}`}
                      onClick={() => setCartQuantity(item, quantity + 1)}
                      className="p-1.5 border border-[#D6D8DC] rounded hover:bg-[#EEEEEE]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${item.name} from cart`}
                      onClick={() => setCartQuantity(item, 0)}
                      className="p-1.5 text-[#686D76] hover:text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Totals Box */}
          <div className="bg-[#EEEEEE] rounded-md p-4 space-y-2 text-sm tabular-nums">
            <div className="flex justify-between text-[#686D76]">
              <span>Subtotal (Excl. VAT)</span>
              <span className="font-mono text-[#373A40]">{formatMoney(totals.subtotal)}</span>
            </div>
            <div className="flex justify-between text-[#686D76]">
              <span>VAT (15%)</span>
              <span className="font-mono text-[#373A40]">{formatMoney(totals.vatAmount)}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#D6D8DC] text-base font-semibold text-[#373A40]">
              <span>Grand Total (Incl. 15% VAT)</span>
              <span className="font-mono">{formatMoney(totals.totalAmount)}</span>
            </div>
          </div>

          <form onSubmit={handleCheckout} className="space-y-4">
            {/* Sale Mode Segmented Control */}
            <div>
              <span className="block text-xs font-medium text-[#373A40] mb-1.5">
                Transaction Type
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#EEEEEE] rounded-md">
                <button
                  type="button"
                  onClick={() => {
                    setSaleType('cash');
                    setCheckoutError(null);
                  }}
                  className={`py-2 text-xs font-medium rounded transition-colors ${
                    saleType === 'cash'
                      ? 'bg-[#373A40] text-white'
                      : 'text-[#686D76] hover:text-[#373A40]'
                  }`}
                >
                  Direct Sale (Paid)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaleType('credit');
                    setCheckoutError(null);
                  }}
                  className={`py-2 text-xs font-medium rounded transition-colors ${
                    saleType === 'credit'
                      ? 'bg-[#373A40] text-white'
                      : 'text-[#686D76] hover:text-[#373A40]'
                  }`}
                >
                  Nearby Store Credit
                </button>
              </div>
              <p className="text-[11px] text-[#686D76] mt-1.5">
                {saleType === 'credit'
                  ? 'Credit sales are issued strictly to nearby partner stores, not direct customers.'
                  : 'Direct customers pay in full at checkout via Cash, Bank Transfer, Telebirr, or Cheque.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="pos-sale-date"
                  className="block text-xs font-medium text-[#373A40] mb-1"
                >
                  Sale Date
                </label>
                <input
                  id="pos-sale-date"
                  type="date"
                  value={saleDate}
                  onChange={(e) => setSaleDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-[#D6D8DC] rounded-md"
                  required
                />
              </div>

              {saleType === 'cash' ? (
                <div>
                  <label
                    htmlFor="pos-payment-method"
                    className="block text-xs font-medium text-[#373A40] mb-1"
                  >
                    Payment Method
                  </label>
                  <select
                    id="pos-payment-method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#D6D8DC] rounded-md bg-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Telebirr">Telebirr</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="pos-due-date"
                    className="block text-xs font-medium text-[#373A40] mb-1"
                  >
                    Credit Due Date *
                  </label>
                  <input
                    id="pos-due-date"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D6D8DC] rounded-md"
                    required
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="pos-customer-name"
                  className="block text-xs font-medium text-[#373A40] mb-1"
                >
                  {saleType === 'credit' ? 'Nearby Store Name *' : 'Customer Name (Optional)'}
                </label>
                <input
                  id="pos-customer-name"
                  type="text"
                  list={saleType === 'credit' && nearbyStoreProfiles.length > 0 ? 'nearby-stores-list' : undefined}
                  value={customerName}
                  onChange={(e) => handleStoreNameChange(e.target.value)}
                  placeholder={
                    saleType === 'credit'
                      ? 'e.g. Bole Heights Hardware Store'
                      : 'e.g. Walk-in Customer'
                  }
                  className="w-full px-3 py-2 text-xs border border-[#D6D8DC] rounded-md"
                />
                {saleType === 'credit' && nearbyStoreProfiles.length > 0 && (
                  <datalist id="nearby-stores-list">
                    {nearbyStoreProfiles.map((store) => (
                      <option key={store.name} value={store.name} />
                    ))}
                  </datalist>
                )}
              </div>

              <div>
                <label
                  htmlFor="pos-customer-phone"
                  className="block text-xs font-medium text-[#373A40] mb-1"
                >
                  {saleType === 'credit' ? 'Store Contact Phone *' : 'Customer Phone (Optional)'}
                </label>
                <input
                  id="pos-customer-phone"
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+251 9..."
                  className="w-full px-3 py-2 text-xs border border-[#D6D8DC] rounded-md"
                />
              </div>
            </div>

            {saleType === 'credit' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-[#F8F9FA] border border-[#D6D8DC] rounded-md">
                <div>
                  <label
                    htmlFor="pos-customer-site"
                    className="block text-xs font-medium text-[#373A40] mb-1"
                  >
                    Store Location / Area *
                  </label>
                  <input
                    id="pos-customer-site"
                    type="text"
                    value={customerSite}
                    onChange={(e) => setCustomerSite(e.target.value)}
                    placeholder="e.g. Bole Atlas Area"
                    className="w-full px-3 py-2 text-xs border border-[#D6D8DC] rounded-md bg-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pos-initial-deposit"
                    className="block text-xs font-medium text-[#373A40] mb-1"
                  >
                    Initial Deposit Paid (ETB)
                  </label>
                  <input
                    id="pos-initial-deposit"
                    type="number"
                    min={0}
                    step="0.01"
                    value={initialDeposit}
                    onChange={(e) => setInitialDeposit(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D6D8DC] rounded-md bg-white tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2 flex justify-between text-xs pt-1 text-[#373A40] tabular-nums">
                  <span>Remaining Credit Balance Due:</span>
                  <span className="font-mono font-semibold">
                    {formatMoney(creditBalancePreview)}
                  </span>
                </div>
              </div>
            )}

            {checkoutError && (
              <div
                role="alert"
                className="p-3 text-xs bg-red-50 border border-red-200 text-red-800 rounded-md"
              >
                {checkoutError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || cartLines.length === 0}
              className="w-full py-2.5 px-4 bg-[#373A40] hover:bg-[#2a2d32] disabled:opacity-40 text-white text-sm font-medium rounded-md transition-colors"
            >
              {submitting
                ? 'Processing...'
                : saleType === 'credit'
                ? 'Record Store Credit Sale & Deduct Stock'
                : 'Complete Sale & Deduct Stock'}
            </button>
          </form>
        </div>
      </div>

      {/* Receipt Modal */}
      {receiptSale && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-dialog-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#D6D8DC] rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-[#EEEEEE] pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-700" aria-hidden="true" />
                <div>
                  <h2 id="receipt-dialog-title" className="text-base font-semibold text-[#373A40]">
                    Sale Recorded · {receiptSale.receiptNumber}
                  </h2>
                  <p className="text-xs text-[#686D76]">
                    Inventory deducted · {receiptSale.saleType === 'credit' ? 'Store Credit Sale' : receiptSale.paymentMethod}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close receipt modal"
                onClick={() => setReceiptSale(null)}
                className="p-1 text-[#686D76] hover:text-[#373A40]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-[#373A40]">
              <div className="flex justify-between text-[#686D76]">
                <span>CIMEN Construction &amp; Materials Supply</span>
                <span className="font-mono">{receiptSale.saleDate}</span>
              </div>
              {receiptSale.customerName && (
                <div>
                  {receiptSale.saleType === 'credit' ? 'Nearby Store' : 'Customer'}: {receiptSale.customerName}
                </div>
              )}
              {receiptSale.saleType === 'credit' && receiptSale.customerSite && (
                <div className="text-[#686D76]">Store Location: {receiptSale.customerSite}</div>
              )}
              <div className="border-t border-b border-[#EEEEEE] py-2 space-y-1.5">
                {receiptSale.items.map((line) => (
                  <div key={line.itemId} className="flex justify-between tabular-nums">
                    <span>
                      {line.name} × {line.quantity} {line.unit}
                    </span>
                    <span className="font-mono">{formatMoney(line.lineSubtotal)}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1 tabular-nums pt-1">
                <div className="flex justify-between text-[#686D76]">
                  <span>Subtotal (Excl. VAT)</span>
                  <span className="font-mono">{formatMoney(receiptSale.subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#686D76]">
                  <span>VAT (15%)</span>
                  <span className="font-mono">{formatMoney(receiptSale.vatAmount)}</span>
                </div>
                <div className="flex justify-between font-semibold text-sm">
                  <span>Grand Total</span>
                  <span className="font-mono">{formatMoney(receiptSale.totalAmount)}</span>
                </div>
                <div className="flex justify-between text-[#686D76]">
                  <span>Amount Paid</span>
                  <span className="font-mono">{formatMoney(receiptSale.amountPaid)}</span>
                </div>
                {receiptSale.balanceDue > 0 && (
                  <div className="flex justify-between font-medium text-amber-800">
                    <span>Credit Balance Due</span>
                    <span className="font-mono">{formatMoney(receiptSale.balanceDue)}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 no-print">
              <button
                type="button"
                onClick={() => downloadSaleReceiptPdf(receiptSale, workspace.currency)}
                className="flex-1 py-2 px-3 text-xs font-medium border border-[#D6D8DC] rounded-md hover:bg-[#EEEEEE] flex items-center justify-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save PDF</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2 px-3 text-xs font-medium border border-[#D6D8DC] rounded-md hover:bg-[#EEEEEE] flex items-center justify-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => setReceiptSale(null)}
                className="flex-1 py-2 px-3 text-xs font-medium bg-[#373A40] text-white rounded-md hover:bg-[#2a2d32]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
