import * as XLSX from 'xlsx';
import {
  BLUEPRINT_LIMITS,
  InventoryItem,
  MATERIAL_CATEGORIES,
  MATERIAL_UNITS,
} from '../types/pos';
import {
  buildExcelWorkbookBytes,
  downloadTablePdf,
  triggerBinaryDownload,
} from './documentExport';
import { generateSafeId, roundMoney, sanitizeText } from './posMath';

export type DuplicateSkuStrategy = 'update' | 'skip';
export type ImportRowAction = 'create' | 'update' | 'skip' | 'error';

export interface InventoryTemplateColumn {
  key: keyof InventoryImportNormalizedRow;
  header: string;
  required: boolean;
  example: string;
  notes: string;
}

export interface InventoryImportNormalizedRow {
  sku: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  reorderLevel: number;
  costPrice: number;
  sellingPrice: number;
  supplier: string;
}

export interface ParsedInventoryImportRow {
  rowNumber: number;
  rawSku: string;
  rawName: string;
  item: InventoryItem | null;
  action: ImportRowAction;
  existingId?: string;
  errors: string[];
  warnings: string[];
}

export interface InventoryImportSummary {
  totalRows: number;
  createCount: number;
  updateCount: number;
  skipCount: number;
  errorCount: number;
  validCount: number;
}

export interface InventoryImportParseResult {
  headerError: string | null;
  detectedHeaders: string[];
  rows: ParsedInventoryImportRow[];
  summary: InventoryImportSummary;
}

export interface PdfTextSpan {
  str: string;
  x: number;
  y: number;
  width: number;
}

export const INVENTORY_TEMPLATE_COLUMNS: InventoryTemplateColumn[] = [
  {
    key: 'sku',
    header: 'sku',
    required: true,
    example: 'CEM-OPC-50',
    notes: 'Unique SKU code (max 40 chars, auto-uppercased)',
  },
  {
    key: 'name',
    header: 'name',
    required: true,
    example: 'OPC Cement 50kg Bag',
    notes: 'Material name (max 120 chars)',
  },
  {
    key: 'category',
    header: 'category',
    required: false,
    example: MATERIAL_CATEGORIES[0],
    notes: `Defaults to "${MATERIAL_CATEGORIES[0]}" if blank`,
  },
  {
    key: 'unit',
    header: 'unit',
    required: false,
    example: MATERIAL_UNITS[0],
    notes: `Defaults to "${MATERIAL_UNITS[0]}" if blank (Bags, Pcs, Tons, m3, etc.)`,
  },
  {
    key: 'quantity',
    header: 'quantity',
    required: false,
    example: '150',
    notes: 'Opening stock quantity (>= 0, defaults to 0)',
  },
  {
    key: 'reorderLevel',
    header: 'reorderLevel',
    required: false,
    example: '30',
    notes: 'Low-stock alert threshold (>= 0, defaults to 10)',
  },
  {
    key: 'costPrice',
    header: 'costPrice',
    required: false,
    example: '820.00',
    notes: 'Unit cost price in ETB (>= 0, defaults to 0)',
  },
  {
    key: 'sellingPrice',
    header: 'sellingPrice',
    required: false,
    example: '980.00',
    notes: 'Unit selling price excl. 15% VAT in ETB (>= 0, defaults to 0)',
  },
  {
    key: 'supplier',
    header: 'supplier',
    required: false,
    example: 'Derba Midroc Cement',
    notes: 'Optional primary supplier name (max 120 chars)',
  },
];

const TEMPLATE_SAMPLE_ROWS: Array<Array<string | number>> = [
  [
    'HRD-NAIL-100',
    'Common Wire Nail 100mm (5kg Box)',
    'Hardware & Tools',
    'Boxes',
    80,
    20,
    620,
    780,
    'Addis Hardware Supply',
  ],
  [
    'FIN-PNT-20L',
    'Exterior Weatherproof Paint (20L)',
    'Finishing & Tiles',
    'Pcs',
    35,
    10,
    3450,
    4200,
    'Kadisco Paint Industry',
  ],
];

const HEADER_ALIASES: Record<string, keyof InventoryImportNormalizedRow> = {
  sku: 'sku',
  skucode: 'sku',
  code: 'sku',
  itemcode: 'sku',
  materialcode: 'sku',

  name: 'name',
  material: 'name',
  materialname: 'name',
  item: 'name',
  itemname: 'name',
  productname: 'name',
  description: 'name',

  category: 'category',
  group: 'category',
  type: 'category',

  unit: 'unit',
  uom: 'unit',
  unitofmeasure: 'unit',

  quantity: 'quantity',
  qty: 'quantity',
  stock: 'quantity',
  stockqty: 'quantity',
  stockquantity: 'quantity',
  onhand: 'quantity',

  reorderlevel: 'reorderLevel',
  reorder: 'reorderLevel',
  minstock: 'reorderLevel',
  reorderpoint: 'reorderLevel',
  alertlevel: 'reorderLevel',

  costprice: 'costPrice',
  cost: 'costPrice',
  unitcost: 'costPrice',
  unitcostprice: 'costPrice',

  sellingprice: 'sellingPrice',
  selling: 'sellingPrice',
  sellingexclvat: 'sellingPrice',
  sellingpriceexclvat: 'sellingPrice',
  price: 'sellingPrice',
  unitprice: 'sellingPrice',

  supplier: 'supplier',
  vendor: 'supplier',
  primarysupplier: 'supplier',
};

export function buildInventoryImportTemplateWorkbookBytes(): Uint8Array {
  return buildExcelWorkbookBytes({
    sheetName: 'Inventory',
    headers: INVENTORY_TEMPLATE_COLUMNS.map((c) => c.header),
    rows: TEMPLATE_SAMPLE_ROWS,
    extraSheets: [
      {
        sheetName: 'Reference',
        headers: ['Column', 'Required', 'Valid Values / Notes'],
        rows: INVENTORY_TEMPLATE_COLUMNS.map((c) => [
          c.header,
          c.required ? 'Required' : 'Optional',
          c.notes,
        ]),
      },
    ],
  });
}

export function downloadInventoryImportTemplateExcel() {
  const bytes = buildInventoryImportTemplateWorkbookBytes();
  triggerBinaryDownload(
    bytes,
    'cimen-inventory-template.xlsx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

export function downloadInventoryImportTemplatePdf() {
  downloadTablePdf({
    filename: 'cimen-inventory-template.pdf',
    title: 'Inventory Bulk Import Template',
    subtitle: 'Required columns: sku, name. Optional columns default cleanly if left blank.',
    headers: INVENTORY_TEMPLATE_COLUMNS.map((c) => c.header),
    rows: TEMPLATE_SAMPLE_ROWS,
    orientation: 'landscape',
    rightAlignedColumns: [4, 5, 6, 7],
  });
}

export function buildSampleSpreadsheetText(): string {
  const headers = INVENTORY_TEMPLATE_COLUMNS.map((c) => c.header).join('\t');
  const rows = TEMPLATE_SAMPLE_ROWS.map((row) => row.join('\t'));
  return [headers, ...rows].join('\n');
}

export function parseExcelBufferToMatrix(buffer: ArrayBuffer): string[][] {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const preferredSheet =
    workbook.SheetNames.find((s) => s.toLowerCase().includes('inventory')) ??
    workbook.SheetNames[0];
  if (!preferredSheet) return [];

  const sheet = workbook.Sheets[preferredSheet];
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  return rawRows
    .map((row) => row.map((cell) => String(cell ?? '').trim()))
    .filter((row) => row.some((cell) => cell.length > 0));
}

export function extractMatrixFromPdfItems(spans: PdfTextSpan[]): string[][] {
  const cleanSpans = spans
    .map((s) => ({
      str: s.str.replace(/\s+/g, ' ').trim(),
      x: s.x,
      y: s.y,
      width: s.width,
    }))
    .filter((s) => s.str.length > 0);

  if (cleanSpans.length === 0) return [];

  // Sort top-to-bottom (higher PDF Y first), then left-to-right
  const sorted = [...cleanSpans].sort((a, b) => {
    if (Math.abs(a.y - b.y) > 4) return b.y - a.y;
    return a.x - b.x;
  });

  const lineGroups: PdfTextSpan[][] = [];
  for (const span of sorted) {
    const lastGroup = lineGroups[lineGroups.length - 1];
    if (lastGroup && Math.abs(lastGroup[0].y - span.y) <= 4) {
      lastGroup.push(span);
    } else {
      lineGroups.push([span]);
    }
  }

  const rawLineCells = lineGroups.map((group) => {
    const ordered = [...group].sort((a, b) => a.x - b.x);
    const merged: Array<{ text: string; startX: number; endX: number; centerX: number }> = [];

    for (const span of ordered) {
      const prev = merged[merged.length - 1];
      const gap = prev ? span.x - prev.endX : Infinity;
      if (prev && gap >= -2 && gap <= 6) {
        prev.text = `${prev.text} ${span.str}`.trim();
        prev.endX = Math.max(prev.endX, span.x + Math.max(span.width, 4));
        prev.centerX = (prev.startX + prev.endX) / 2;
      } else {
        const endX = span.x + Math.max(span.width, 4);
        merged.push({
          text: span.str,
          startX: span.x,
          endX,
          centerX: (span.x + endX) / 2,
        });
      }
    }
    return merged;
  });

  // Detect the header line so sparse rows below it align cleanly to columns
  const headerLineIdx = rawLineCells.findIndex((cells) => {
    const keys = new Set(cells.map((c) => HEADER_ALIASES[normalizeHeaderKey(c.text)]).filter(Boolean));
    return keys.has('sku') && keys.has('name');
  });

  if (headerLineIdx === -1) {
    return rawLineCells.map((cells) => cells.map((c) => c.text));
  }

  const headerCells = rawLineCells[headerLineIdx];
  const headerBounds = headerCells.map((cell, idx) => {
    const prevMid = idx === 0 ? -Infinity : (headerCells[idx - 1].endX + cell.startX) / 2;
    const nextMid =
      idx === headerCells.length - 1
        ? Infinity
        : (cell.endX + headerCells[idx + 1].startX) / 2;
    return { prevMid, nextMid };
  });

  const matrix: string[][] = [headerCells.map((c) => c.text)];
  for (let i = headerLineIdx + 1; i < rawLineCells.length; i += 1) {
    const rowCells = rawLineCells[i];
    const rowTextJoined = rowCells.map((c) => c.text).join(' ');
    if (/^Generated \d{4}-\d{2}-\d{2}|^Page \d+ of \d+$/i.test(rowTextJoined)) {
      continue;
    }

    const aligned = new Array<string>(headerCells.length).fill('');
    for (const cell of rowCells) {
      let bestIdx = headerBounds.findIndex(
        (b) => cell.centerX >= b.prevMid && cell.centerX < b.nextMid
      );
      if (bestIdx === -1) {
        bestIdx = headerBounds.length - 1;
      }
      aligned[bestIdx] = aligned[bestIdx] ? `${aligned[bestIdx]} ${cell.text}` : cell.text;
    }

    if (aligned.some((val) => val.length > 0)) {
      matrix.push(aligned);
    }
  }

  return matrix;
}

export async function parsePdfBufferToMatrix(buffer: ArrayBuffer): Promise<string[][]> {
  const pdfjs = await import('pdfjs-dist');
  const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const allMatrixRows: string[][] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const spans: PdfTextSpan[] = [];
    for (const item of content.items) {
      if ('str' in item && item.str.trim()) {
        const transform = item.transform as number[];
        spans.push({
          str: item.str,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
          width: item.width ?? 0,
        });
      }
    }
    const pageRows = extractMatrixFromPdfItems(spans);
    if (pageNum === 1) {
      allMatrixRows.push(...pageRows);
    } else {
      // Skip repeated table header row on subsequent PDF pages
      const firstRow = pageRows[0] ?? [];
      const firstKeys = new Set(
        firstRow.map((h) => HEADER_ALIASES[normalizeHeaderKey(h)]).filter(Boolean)
      );
      const startIndex = firstKeys.has('sku') && firstKeys.has('name') ? 1 : 0;
      allMatrixRows.push(...pageRows.slice(startIndex));
    }
  }

  return allMatrixRows;
}

function detectDelimiter(headerLine: string): '\t' | ';' | ',' {
  const countOutsideQuotes = (delim: string): number => {
    let inQuotes = false;
    let count = 0;
    for (let i = 0; i < headerLine.length; i += 1) {
      const ch = headerLine[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (!inQuotes && ch === delim) {
        count += 1;
      }
    }
    return count;
  };

  const tabCount = countOutsideQuotes('\t');
  const semiCount = countOutsideQuotes(';');
  const commaCount = countOutsideQuotes(',');

  if (tabCount > commaCount && tabCount >= semiCount) return '\t';
  if (semiCount > commaCount && semiCount > 0) return ';';
  return ',';
}

export function parseDelimitedRows(rawText: string): string[][] {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const firstLineBreak = cleaned.search(/\r\n|\r|\n/);
  const firstLine = firstLineBreak === -1 ? cleaned : cleaned.slice(0, firstLineBreak);
  const delimiter = detectDelimiter(firstLine);

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && cleaned[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

function normalizeHeaderKey(header: string): string {
  return header
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function parseNonNegativeNumber(
  raw: string,
  fieldLabel: string,
  defaultValue: number,
  errors: string[]
): number {
  const trimmed = raw.trim();
  if (!trimmed) return defaultValue;
  const normalized = trimmed
    .replace(/^etb\s*/i, '')
    .replace(/,/g, '')
    .trim();
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    errors.push(`${fieldLabel} must be a valid non-negative number (got "${trimmed}").`);
    return 0;
  }
  return roundMoney(parsed);
}

function resolveCanonicalValue(value: string, candidates: readonly string[], fallback: string): string {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  const match = candidates.find((c) => c.toLowerCase() === trimmed.toLowerCase());
  return match ?? trimmed;
}

export function parseAndValidateInventoryMatrix(
  parsedMatrix: string[][],
  existingInventory: InventoryItem[],
  duplicateStrategy: DuplicateSkuStrategy
): InventoryImportParseResult {
  if (parsedMatrix.length === 0) {
    return {
      headerError: 'No table rows found. Download the Excel or PDF template to get started.',
      detectedHeaders: [],
      rows: [],
      summary: {
        totalRows: 0,
        createCount: 0,
        updateCount: 0,
        skipCount: 0,
        errorCount: 0,
        validCount: 0,
      },
    };
  }

  // Locate header row within the first 15 rows (handles Excel title rows or PDF headers)
  let headerRowIdx = 0;
  let foundHeaderRow = false;
  const scanLimit = Math.min(parsedMatrix.length, 15);
  for (let idx = 0; idx < scanLimit; idx += 1) {
    const candidateFields = new Set(
      parsedMatrix[idx]
        .map((h) => HEADER_ALIASES[normalizeHeaderKey(h)])
        .filter(Boolean)
    );
    if (candidateFields.has('sku') && candidateFields.has('name')) {
      headerRowIdx = idx;
      foundHeaderRow = true;
      break;
    }
  }

  const rawHeaders = parsedMatrix[headerRowIdx];
  const columnMap = new Map<number, keyof InventoryImportNormalizedRow>();
  const mappedFields = new Set<keyof InventoryImportNormalizedRow>();

  rawHeaders.forEach((header, idx) => {
    const canonical = HEADER_ALIASES[normalizeHeaderKey(header)];
    if (canonical && !mappedFields.has(canonical)) {
      columnMap.set(idx, canonical);
      mappedFields.add(canonical);
    }
  });

  if (!foundHeaderRow || !mappedFields.has('sku') || !mappedFields.has('name')) {
    return {
      headerError:
        'Missing required columns: "sku" and "name" headers must be present. Download the Excel or PDF template for the exact format.',
      detectedHeaders: rawHeaders,
      rows: [],
      summary: {
        totalRows: 0,
        createCount: 0,
        updateCount: 0,
        skipCount: 0,
        errorCount: 0,
        validCount: 0,
      },
    };
  }

  const existingBySku = new Map<string, InventoryItem>();
  for (const item of existingInventory) {
    existingBySku.set(item.sku.trim().toUpperCase(), item);
  }

  const seenSkusInBatch = new Set<string>();
  const rows: ParsedInventoryImportRow[] = [];

  for (let i = headerRowIdx + 1; i < parsedMatrix.length; i += 1) {
    const rawCells = parsedMatrix[i];
    if (!rawCells.some((cell) => cell.trim().length > 0)) continue;

    const rowNumber = i + 1;
    const rawValues: Partial<Record<keyof InventoryImportNormalizedRow, string>> = {};
    columnMap.forEach((field, colIdx) => {
      rawValues[field] = rawCells[colIdx] ?? '';
    });

    const errors: string[] = [];
    const warnings: string[] = [];

    const rawSku = (rawValues.sku ?? '').trim();
    const rawName = (rawValues.name ?? '').trim();
    const cleanSku = sanitizeText(rawSku.toUpperCase(), BLUEPRINT_LIMITS.SKU_MAX);
    const cleanName = sanitizeText(rawName, BLUEPRINT_LIMITS.ITEM_NAME_MAX);

    if (!cleanSku) {
      errors.push('SKU is required.');
    }
    if (rawSku.length > BLUEPRINT_LIMITS.SKU_MAX) {
      errors.push(`SKU exceeds ${BLUEPRINT_LIMITS.SKU_MAX} characters.`);
    }
    if (!cleanName) {
      errors.push('Material Name is required.');
    }
    if (rawName.length > BLUEPRINT_LIMITS.ITEM_NAME_MAX) {
      errors.push(`Material Name exceeds ${BLUEPRINT_LIMITS.ITEM_NAME_MAX} characters.`);
    }

    if (cleanSku && seenSkusInBatch.has(cleanSku)) {
      errors.push(`Duplicate SKU "${cleanSku}" appears more than once in this import.`);
    } else if (cleanSku) {
      seenSkusInBatch.add(cleanSku);
    }

    const rawCategory = rawValues.category ?? '';
    const category = sanitizeText(
      resolveCanonicalValue(rawCategory, MATERIAL_CATEGORIES, MATERIAL_CATEGORIES[0]),
      BLUEPRINT_LIMITS.CATEGORY_MAX
    );
    if (!rawCategory.trim()) {
      warnings.push(`Category defaulted to "${MATERIAL_CATEGORIES[0]}".`);
    }

    const rawUnit = rawValues.unit ?? '';
    const unit = sanitizeText(
      resolveCanonicalValue(rawUnit, MATERIAL_UNITS, MATERIAL_UNITS[0]),
      BLUEPRINT_LIMITS.UNIT_MAX
    );
    if (!rawUnit.trim()) {
      warnings.push(`Unit defaulted to "${MATERIAL_UNITS[0]}".`);
    }

    const quantity = parseNonNegativeNumber(rawValues.quantity ?? '', 'Quantity', 0, errors);
    const reorderLevel = parseNonNegativeNumber(
      rawValues.reorderLevel ?? '',
      'Reorder Level',
      10,
      errors
    );
    const costPrice = parseNonNegativeNumber(rawValues.costPrice ?? '', 'Cost Price', 0, errors);
    const sellingPrice = parseNonNegativeNumber(
      rawValues.sellingPrice ?? '',
      'Selling Price',
      0,
      errors
    );

    const supplier = sanitizeText(rawValues.supplier ?? '', BLUEPRINT_LIMITS.SUPPLIER_MAX);

    const existing = cleanSku ? existingBySku.get(cleanSku) : undefined;

    if (errors.length > 0) {
      rows.push({
        rowNumber,
        rawSku,
        rawName,
        item: null,
        action: 'error',
        existingId: existing?.id,
        errors,
        warnings,
      });
      continue;
    }

    if (existing && duplicateStrategy === 'skip') {
      rows.push({
        rowNumber,
        rawSku: cleanSku,
        rawName: cleanName,
        item: null,
        action: 'skip',
        existingId: existing.id,
        errors: [],
        warnings: [`SKU "${cleanSku}" already exists — skipped.`],
      });
      continue;
    }

    const action: ImportRowAction = existing ? 'update' : 'create';
    const item: InventoryItem = {
      id: existing ? existing.id : generateSafeId('inv'),
      sku: cleanSku,
      name: cleanName,
      category,
      unit,
      quantity,
      reorderLevel,
      costPrice,
      sellingPrice,
      supplier,
    };

    rows.push({
      rowNumber,
      rawSku: cleanSku,
      rawName: cleanName,
      item,
      action,
      existingId: existing?.id,
      errors: [],
      warnings,
    });
  }

  let createCount = 0;
  let updateCount = 0;
  let skipCount = 0;
  let errorCount = 0;

  for (const row of rows) {
    if (row.action === 'create') createCount += 1;
    else if (row.action === 'update') updateCount += 1;
    else if (row.action === 'skip') skipCount += 1;
    else if (row.action === 'error') errorCount += 1;
  }

  return {
    headerError: null,
    detectedHeaders: rawHeaders,
    rows,
    summary: {
      totalRows: rows.length,
      createCount,
      updateCount,
      skipCount,
      errorCount,
      validCount: createCount + updateCount,
    },
  };
}

export function parseAndValidateInventoryImport(
  rawText: string,
  existingInventory: InventoryItem[],
  duplicateStrategy: DuplicateSkuStrategy
): InventoryImportParseResult {
  const parsedMatrix = parseDelimitedRows(rawText);
  return parseAndValidateInventoryMatrix(parsedMatrix, existingInventory, duplicateStrategy);
}
