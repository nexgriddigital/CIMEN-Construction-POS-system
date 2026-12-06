import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInventoryImportTemplateWorkbookBytes,
  buildSampleSpreadsheetText,
  extractMatrixFromPdfItems,
  parseAndValidateInventoryImport,
  parseAndValidateInventoryMatrix,
  parseExcelBufferToMatrix,
} from './inventoryImport';
import { InventoryItem } from '../types/pos';

const SAMPLE_EXISTING: InventoryItem[] = [
  {
    id: 'inv-cem-opc-50',
    sku: 'CEM-OPC-50',
    name: 'OPC Cement 50kg Bag',
    category: 'Cement & Binders',
    unit: 'Bags',
    quantity: 420,
    reorderLevel: 80,
    costPrice: 820,
    sellingPrice: 980,
    supplier: 'Derba Midroc Cement',
  },
];

test('Excel template workbook round-trips cleanly through parseExcelBufferToMatrix and validator', () => {
  const bytes = buildInventoryImportTemplateWorkbookBytes();
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const matrix = parseExcelBufferToMatrix(buffer);

  assert.equal(matrix.length, 3);
  assert.deepEqual(matrix[0], [
    'sku',
    'name',
    'category',
    'unit',
    'quantity',
    'reorderLevel',
    'costPrice',
    'sellingPrice',
    'supplier',
  ]);
  assert.equal(matrix[1][0], 'HRD-NAIL-100');
  assert.equal(matrix[2][0], 'FIN-PNT-20L');

  const validated = parseAndValidateInventoryMatrix(matrix, [], 'update');
  assert.equal(validated.headerError, null);
  assert.equal(validated.summary.createCount, 2);
  assert.equal(validated.summary.errorCount, 0);
});

test('extractMatrixFromPdfItems reconstructs PDF table rows and skips title/footer lines', () => {
  const matrix = extractMatrixFromPdfItems([
    { str: 'CIMEN Construction & Construction Materials Supply', x: 36, y: 550, width: 280 },
    { str: 'sku', x: 40, y: 500, width: 22 },
    { str: 'name', x: 110, y: 500, width: 32 },
    { str: 'category', x: 260, y: 500, width: 45 },
    { str: 'unit', x: 360, y: 500, width: 24 },
    { str: 'quantity', x: 420, y: 500, width: 42 },
    { str: 'costPrice', x: 490, y: 500, width: 48 },
    { str: 'sellingPrice', x: 560, y: 500, width: 58 },

    { str: 'PDF-001', x: 40, y: 480, width: 42 },
    { str: 'Waterproof Sealant', x: 110, y: 480, width: 95 },
    { str: 'Finishing & Tiles', x: 260, y: 480, width: 78 },
    { str: 'Boxes', x: 360, y: 480, width: 28 },
    { str: '45', x: 430, y: 480, width: 14 },
    { str: '1200', x: 500, y: 480, width: 24 },
    { str: '1550', x: 575, y: 480, width: 24 },

    { str: 'Page 1 of 1', x: 520, y: 20, width: 50 },
  ]);

  const validated = parseAndValidateInventoryMatrix(matrix, [], 'update');
  assert.equal(validated.headerError, null);
  assert.equal(validated.summary.createCount, 1);
  assert.equal(validated.rows[0].item?.sku, 'PDF-001');
  assert.equal(validated.rows[0].item?.name, 'Waterproof Sealant');
  assert.equal(validated.rows[0].item?.quantity, 45);
  assert.equal(validated.rows[0].item?.costPrice, 1200);
  assert.equal(validated.rows[0].item?.sellingPrice, 1550);
});

test('buildSampleSpreadsheetText and Excel tab paste parse and validate properly', () => {
  const sampleText = buildSampleSpreadsheetText();
  const parsed = parseAndValidateInventoryImport(sampleText, [], 'update');
  assert.equal(parsed.headerError, null);
  assert.equal(parsed.summary.createCount, 2);

  const tsvPaste =
    'SKU Code\tMaterial Name\tStock Qty\tCost\tSelling Price\n' +
    'pvc-bend-20\tPVC Elbow 20mm\t300\t25\t40\n';
  const tsvResult = parseAndValidateInventoryImport(tsvPaste, [], 'update');
  assert.equal(tsvResult.headerError, null);
  assert.equal(tsvResult.summary.createCount, 1);
  assert.equal(tsvResult.rows[0].item?.sku, 'PVC-BEND-20');
  assert.equal(tsvResult.rows[0].item?.category, 'Cement & Binders');
  assert.equal(tsvResult.rows[0].item?.unit, 'Bags');
});

test('parseAndValidateInventoryMatrix supports update vs skip strategy, title rows, invalid numbers, and duplicate SKUs', () => {
  const matrix = [
    ['CIMEN Inventory Sheet'],
    ['sku', 'name', 'category', 'unit', 'quantity', 'reorderLevel', 'costPrice', 'sellingPrice', 'supplier'],
    ['cem-opc-50', 'OPC Cement 50kg Bag Updated', 'Cement & Binders', 'Bags', '500', '90', '835', '1010', 'Derba Midroc'],
    ['NEW-001', 'New Waterproof Sealant', 'Finishing & Tiles', 'Boxes', '25', '5', '1100', '1450', 'Kadisco'],
    ['NEW-001', 'Duplicate New Item', 'Finishing & Tiles', 'Boxes', '10', '5', '1100', '1450', 'Kadisco'],
    ['BAD-002', 'Invalid Price Material', 'Hardware & Tools', 'Pcs', '-5', '10', 'abc', '100', 'Vendor'],
    ['', 'Missing SKU Material', 'Hardware & Tools', 'Pcs', '10', '5', '100', '150', 'Vendor'],
  ];

  const updateMode = parseAndValidateInventoryMatrix(matrix, SAMPLE_EXISTING, 'update');
  assert.equal(updateMode.headerError, null);
  assert.equal(updateMode.summary.updateCount, 1);
  assert.equal(updateMode.summary.createCount, 1);
  assert.equal(updateMode.summary.errorCount, 3);
  assert.equal(updateMode.rows[0].item?.id, 'inv-cem-opc-50');
  assert.equal(updateMode.rows[2].action, 'error');
  assert.match(updateMode.rows[2].errors[0], /Duplicate SKU/);
  assert.equal(updateMode.rows[3].action, 'error');
  assert.equal(updateMode.rows[3].errors.length, 2);

  const skipMode = parseAndValidateInventoryMatrix(matrix, SAMPLE_EXISTING, 'skip');
  assert.equal(skipMode.summary.skipCount, 1);
  assert.equal(skipMode.summary.updateCount, 0);
  assert.equal(skipMode.summary.createCount, 1);
  assert.equal(skipMode.rows[0].action, 'skip');
});

test('parseAndValidateInventoryMatrix returns headerError when required columns are missing', () => {
  const res = parseAndValidateInventoryMatrix(
    [
      ['category', 'quantity', 'costPrice'],
      ['Cement & Binders', '50', '800'],
    ],
    [],
    'update'
  );
  assert.ok(res.headerError);
  assert.equal(res.summary.validCount, 0);
});
