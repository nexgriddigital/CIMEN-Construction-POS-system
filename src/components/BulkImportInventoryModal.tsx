import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Upload,
  X,
} from 'lucide-react';
import { usePosStore } from '../context/PosStoreContext';
import { CimenLoader } from './CimenLoader';
import {
  buildSampleSpreadsheetText,
  downloadInventoryImportTemplateExcel,
  downloadInventoryImportTemplatePdf,
  DuplicateSkuStrategy,
  INVENTORY_TEMPLATE_COLUMNS,
  parseAndValidateInventoryImport,
  parseAndValidateInventoryMatrix,
  parseExcelBufferToMatrix,
  parsePdfBufferToMatrix,
} from '../utils/inventoryImport';
import { formatMoney } from '../utils/posMath';

interface BulkImportInventoryModalProps {
  open: boolean;
  onClose: () => void;
  onImportSuccess?: (result: { created: number; updated: number }) => void;
}

export function BulkImportInventoryModal({
  open,
  onClose,
  onImportSuccess,
}: BulkImportInventoryModalProps) {
  const { inventory, bulkImportInventoryItems } = usePosStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fileMatrix, setFileMatrix] = useState<string[][] | null>(null);
  const [rawPasteText, setRawPasteText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsingFile, setParsingFile] = useState(false);
  const [duplicateStrategy, setDuplicateStrategy] =
    useState<DuplicateSkuStrategy>('update');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [showColumnsGuide, setShowColumnsGuide] = useState(false);

  const parsed = useMemo(() => {
    if (fileMatrix !== null) {
      return parseAndValidateInventoryMatrix(fileMatrix, inventory, duplicateStrategy);
    }
    if (rawPasteText.trim()) {
      return parseAndValidateInventoryImport(rawPasteText, inventory, duplicateStrategy);
    }
    return null;
  }, [fileMatrix, rawPasteText, inventory, duplicateStrategy]);

  if (!open) return null;

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    const lower = file.name.toLowerCase();
    const isExcel =
      lower.endsWith('.xlsx') ||
      lower.endsWith('.xls') ||
      file.type.includes('spreadsheetml') ||
      file.type.includes('ms-excel');
    const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';

    if (!isExcel && !isPdf) {
      setImportError(
        'Only Excel (.xlsx, .xls) and PDF (.pdf) files are supported for import. Download the Excel or PDF template first.'
      );
      return;
    }

    setParsingFile(true);
    try {
      const buffer = await file.arrayBuffer();
      const matrix = isPdf
        ? await parsePdfBufferToMatrix(buffer)
        : parseExcelBufferToMatrix(buffer);

      if (matrix.length === 0) {
        setImportError(
          isPdf
            ? 'No selectable table text was found in this PDF. Export a text-based PDF or upload an Excel (.xlsx) workbook instead.'
            : 'The selected Excel workbook has no readable rows on its sheet.'
        );
        setFileMatrix(null);
        setFileName(null);
        return;
      }

      setFileName(file.name);
      setFileMatrix(matrix);
      setRawPasteText('');
    } catch (err) {
      setImportError(
        err instanceof Error
          ? `Could not read ${file.name}: ${err.message}`
          : 'Could not read the selected Excel or PDF file.'
      );
      setFileMatrix(null);
      setFileName(null);
    } finally {
      setParsingFile(false);
    }
  };

  const handleLoadSampleTemplate = () => {
    setImportError(null);
    setFileMatrix(null);
    setFileName('Sample Excel Rows');
    setRawPasteText(buildSampleSpreadsheetText());
  };

  const handleClearData = () => {
    setFileMatrix(null);
    setRawPasteText('');
    setFileName(null);
    setImportError(null);
  };

  const handleConfirmImport = async () => {
    if (!parsed || parsed.headerError || parsed.summary.validCount === 0) return;

    const entries = parsed.rows
      .filter(
        (r): r is typeof r & { item: NonNullable<typeof r.item>; action: 'create' | 'update' } =>
          (r.action === 'create' || r.action === 'update') && r.item !== null
      )
      .map((r) => ({ action: r.action, item: r.item }));

    if (entries.length === 0) return;

    setImporting(true);
    setImportError(null);
    try {
      const result = await bulkImportInventoryItems(entries);
      handleClearData();
      onImportSuccess?.(result);
      onClose();
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : 'Failed to import inventory items. Check your connection and try again.'
      );
    } finally {
      setImporting(false);
    }
  };

  const handleClose = () => {
    if (importing || parsingFile) return;
    setImportError(null);
    onClose();
  };

  const hasData = fileMatrix !== null || rawPasteText.trim().length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-modal-title"
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="bg-white border border-[#D6D8DC] rounded-lg max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#EEEEEE]">
          <div className="min-w-0">
            <h2
              id="bulk-import-modal-title"
              className="text-base font-semibold text-[#373A40]"
            >
              Bulk Import Inventory Items (Excel or PDF)
            </h2>
            <p className="text-xs text-[#686D76] mt-0.5">
              Download the Excel or PDF template, upload an <span className="font-mono">.xlsx</span>/<span className="font-mono">.xls</span> or <span className="font-mono">.pdf</span> file, or paste cells copied from Excel.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close bulk import modal"
            onClick={handleClose}
            disabled={importing || parsingFile}
            className="p-1.5 text-[#686D76] hover:text-[#373A40] rounded disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          {/* Template & Upload Row */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-5 bg-[#F8F9FA] border border-[#D6D8DC] rounded-lg p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#373A40]">
                <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>1. Download Import Template</span>
              </div>
              <p className="text-xs text-[#686D76] leading-relaxed">
                Includes required columns (<span className="font-mono text-[#373A40]">sku</span>,{' '}
                <span className="font-mono text-[#373A40]">name</span>) plus category, unit, stock qty, reorder level, cost price, selling price, and supplier.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={downloadInventoryImportTemplateExcel}
                  className="px-3 py-2 text-xs font-medium bg-white border border-[#D6D8DC] hover:bg-[#EEEEEE] text-[#373A40] rounded-md transition-colors flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Excel Template (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={downloadInventoryImportTemplatePdf}
                  className="px-3 py-2 text-xs font-medium bg-white border border-[#D6D8DC] hover:bg-[#EEEEEE] text-[#373A40] rounded-md transition-colors flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>PDF Template (.pdf)</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={handleLoadSampleTemplate}
                  className="text-xs font-medium text-[#373A40] underline underline-offset-2 hover:text-black"
                >
                  Load Sample Rows
                </button>
                <button
                  type="button"
                  aria-expanded={showColumnsGuide}
                  onClick={() => setShowColumnsGuide((v) => !v)}
                  className="text-xs text-[#686D76] hover:text-[#373A40] underline underline-offset-2"
                >
                  {showColumnsGuide ? 'Hide column reference' : 'View column reference'}
                </button>
              </div>
            </div>

            <div className="md:col-span-7 border border-dashed border-[#BFC4CC] rounded-lg p-4 flex flex-col justify-between gap-3 bg-white">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#373A40]">
                    2. Upload Excel or PDF File (or Paste from Excel)
                  </span>
                  {fileName && (
                    <span className="text-xs font-mono text-[#373A40] truncate max-w-[200px]">
                      {fileName}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#686D76]">
                  Accepts <span className="font-mono">.xlsx</span>, <span className="font-mono">.xls</span>, or{' '}
                  <span className="font-mono">.pdf</span> files, plus direct copy-paste from Excel.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  id="bulk-import-file-input"
                  type="file"
                  accept=".xlsx,.xls,.pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/pdf"
                  onChange={(e) => {
                    void handleFileSelected(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
                <button
                  type="button"
                  disabled={parsingFile}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-2 text-xs font-medium bg-[#373A40] text-white hover:bg-[#2a2d32] disabled:opacity-50 rounded-md transition-colors flex items-center gap-1.5"
                >
                  {parsingFile ? (
                    <CimenLoader variant="inline" className="w-4 h-4" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{parsingFile ? 'Reading File...' : 'Choose Excel or PDF File'}</span>
                </button>
                {hasData && (
                  <button
                    type="button"
                    onClick={handleClearData}
                    className="px-3 py-2 text-xs font-medium border border-[#D6D8DC] text-[#686D76] hover:text-[#373A40] hover:bg-[#EEEEEE] rounded-md"
                  >
                    Clear Data
                  </button>
                )}
              </div>

              <div>
                <label htmlFor="bulk-import-paste" className="sr-only">
                  Paste rows copied from Excel
                </label>
                <textarea
                  id="bulk-import-paste"
                  rows={3}
                  value={rawPasteText}
                  onChange={(e) => {
                    setFileMatrix(null);
                    setFileName(null);
                    setRawPasteText(e.target.value);
                    setImportError(null);
                  }}
                  placeholder={
                    fileMatrix
                      ? `Loaded ${fileMatrix.length - 1} rows from ${fileName ?? 'file'}. Clear Data to paste manually instead.`
                      : 'Or copy and paste rows directly from Microsoft Excel / Google Sheets (with header row)...'
                  }
                  className="w-full px-3 py-2 text-xs font-mono border border-[#D6D8DC] rounded-md focus:outline-none focus:border-[#373A40] resize-y"
                />
              </div>
            </div>
          </div>

          {showColumnsGuide && (
            <div className="border border-[#D6D8DC] rounded-lg overflow-hidden">
              <div className="bg-[#F8F9FA] px-4 py-2 border-b border-[#D6D8DC] text-xs font-semibold text-[#373A40]">
                Template Column Reference
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#EEEEEE] text-[#686D76]">
                      <th className="py-2 px-3">Column</th>
                      <th className="py-2 px-3">Required</th>
                      <th className="py-2 px-3">Example</th>
                      <th className="py-2 px-3">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEEEEE]">
                    {INVENTORY_TEMPLATE_COLUMNS.map((col) => (
                      <tr key={col.key}>
                        <td className="py-2 px-3 font-mono text-[#373A40]">{col.header}</td>
                        <td className="py-2 px-3">{col.required ? 'Yes' : 'Optional'}</td>
                        <td className="py-2 px-3 font-mono text-[#686D76]">{col.example}</td>
                        <td className="py-2 px-3 text-[#686D76]">{col.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {importError && (
            <div
              role="alert"
              className="p-3 text-xs bg-red-50 border border-red-200 text-red-800 rounded-md flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{importError}</span>
            </div>
          )}

          {/* Validation Preview */}
          {parsed && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <span className="font-semibold text-[#373A40]">
                    Preview ({parsed.summary.totalRows} rows)
                  </span>
                  <span className="text-emerald-800 font-medium">
                    New: {parsed.summary.createCount}
                  </span>
                  <span className="text-[#373A40] font-medium">
                    Update: {parsed.summary.updateCount}
                  </span>
                  {parsed.summary.skipCount > 0 && (
                    <span className="text-[#686D76]">
                      Skipped: {parsed.summary.skipCount}
                    </span>
                  )}
                  {parsed.summary.errorCount > 0 && (
                    <span className="text-red-700 font-medium">
                      Errors: {parsed.summary.errorCount}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 p-1 bg-[#EEEEEE] rounded-md self-start">
                  <button
                    type="button"
                    onClick={() => setDuplicateStrategy('update')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                      duplicateStrategy === 'update'
                        ? 'bg-white text-[#373A40]'
                        : 'text-[#686D76] hover:text-[#373A40]'
                    }`}
                  >
                    Update Matching SKUs
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuplicateStrategy('skip')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                      duplicateStrategy === 'skip'
                        ? 'bg-white text-[#373A40]'
                        : 'text-[#686D76] hover:text-[#373A40]'
                    }`}
                  >
                    Skip Existing SKUs
                  </button>
                </div>
              </div>

              {parsed.headerError ? (
                <div
                  role="alert"
                  className="p-3 text-xs bg-red-50 border border-red-200 text-red-800 rounded-md"
                >
                  {parsed.headerError}
                </div>
              ) : (
                <div className="border border-[#D6D8DC] rounded-lg overflow-hidden">
                  <div className="max-h-64 overflow-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-[#F8F9FA] border-b border-[#D6D8DC] text-[#686D76]">
                        <tr>
                          <th className="py-2 px-3">Row</th>
                          <th className="py-2 px-3">Action</th>
                          <th className="py-2 px-3">SKU</th>
                          <th className="py-2 px-3">Material</th>
                          <th className="py-2 px-3 text-right">Qty</th>
                          <th className="py-2 px-3 text-right">Cost</th>
                          <th className="py-2 px-3 text-right">Selling</th>
                          <th className="py-2 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEEEEE]">
                        {parsed.rows.map((row) => (
                          <tr
                            key={`${row.rowNumber}-${row.rawSku}`}
                            className={row.action === 'error' ? 'bg-red-50/50' : ''}
                          >
                            <td className="py-2 px-3 font-mono text-[#686D76]">
                              {row.rowNumber}
                            </td>
                            <td className="py-2 px-3 font-medium">
                              {row.action === 'create' && (
                                <span className="text-emerald-800">Create</span>
                              )}
                              {row.action === 'update' && (
                                <span className="text-[#373A40]">Update</span>
                              )}
                              {row.action === 'skip' && (
                                <span className="text-[#686D76]">Skip</span>
                              )}
                              {row.action === 'error' && (
                                <span className="text-red-700">Error</span>
                              )}
                            </td>
                            <td className="py-2 px-3 font-mono text-[#373A40]">
                              {row.rawSku || '—'}
                            </td>
                            <td className="py-2 px-3 text-[#373A40]">
                              <div>{row.rawName || '—'}</div>
                              {row.item && (
                                <div className="text-[11px] text-[#686D76]">
                                  {row.item.category}
                                  {row.item.supplier ? ` · ${row.item.supplier}` : ''}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {row.item ? `${row.item.quantity} ${row.item.unit}` : '—'}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {row.item ? formatMoney(row.item.costPrice) : '—'}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {row.item ? formatMoney(row.item.sellingPrice) : '—'}
                            </td>
                            <td className="py-2 px-3">
                              {row.errors.length > 0 ? (
                                <span className="text-red-700">{row.errors.join(' ')}</span>
                              ) : row.warnings.length > 0 ? (
                                <span className="text-[#686D76]">{row.warnings.join(' ')}</span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-emerald-800">
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Ready</span>
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4 border-t border-[#EEEEEE] bg-[#F8F9FA]">
          <p className="text-xs text-[#686D76]">
            {parsed && !parsed.headerError && parsed.summary.errorCount > 0
              ? 'Rows with errors will be ignored. Only valid Create/Update rows will be imported.'
              : 'All imported items update immediately across connected terminals.'}
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={importing || parsingFile}
              className="px-4 py-2 text-xs font-medium bg-white border border-[#D6D8DC] rounded-md hover:bg-[#EEEEEE] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmImport()}
              disabled={
                importing ||
                parsingFile ||
                !parsed ||
                Boolean(parsed.headerError) ||
                parsed.summary.validCount === 0
              }
              className="px-4 py-2 text-xs font-medium bg-[#373A40] text-white rounded-md hover:bg-[#2a2d32] disabled:opacity-50"
            >
              {importing
                ? 'Importing...'
                : parsed && parsed.summary.validCount > 0
                  ? `Import ${parsed.summary.validCount} ${
                      parsed.summary.validCount === 1 ? 'Item' : 'Items'
                    }`
                  : 'Import Items'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
