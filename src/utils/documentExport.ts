import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { SaleRecord } from '../types/pos';
import { formatMoney } from './posMath';

function ensureExtension(filename: string, ext: string): string {
  const lower = filename.toLowerCase();
  return lower.endsWith(ext.toLowerCase()) ? filename : `${filename}${ext}`;
}

export interface ExcelWorkbookInput {
  filename: string;
  sheetName: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  extraSheets?: Array<{
    sheetName: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  }>;
}

export function buildExcelWorkbookBytes(input: Omit<ExcelWorkbookInput, 'filename'>): Uint8Array {
  const wb = XLSX.utils.book_new();

  const appendSheet = (
    name: string,
    headers: string[],
    rows: Array<Array<string | number>>
  ) => {
    const aoa: Array<Array<string | number>> = [headers, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = headers.map((header, colIdx) => {
      let maxLen = header.length;
      for (const row of rows) {
        const len = String(row[colIdx] ?? '').length;
        if (len > maxLen) maxLen = len;
      }
      return { wch: Math.min(Math.max(maxLen + 4, 12), 42) };
    });
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  };

  appendSheet(input.sheetName, input.headers, input.rows);
  if (input.extraSheets) {
    for (const extra of input.extraSheets) {
      appendSheet(extra.sheetName, extra.headers, extra.rows);
    }
  }

  const raw = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer | ArrayLike<number>;
  return new Uint8Array(raw);
}

export function triggerBinaryDownload(
  bytes: Uint8Array,
  filename: string,
  mimeType: string
) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadExcelWorkbook(input: ExcelWorkbookInput) {
  const bytes = buildExcelWorkbookBytes(input);
  triggerBinaryDownload(
    bytes,
    ensureExtension(input.filename, '.xlsx'),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

export interface TablePdfInput {
  filename: string;
  title: string;
  subtitle?: string;
  summaryItems?: Array<{ label: string; value: string }>;
  headers: string[];
  rows: Array<Array<string | number>>;
  orientation?: 'portrait' | 'landscape';
  rightAlignedColumns?: number[];
}

export function downloadTablePdf(input: TablePdfInput) {
  const doc = new jsPDF({
    orientation: input.orientation ?? 'landscape',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 36;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(55, 58, 64);
  doc.text('CIMEN Construction & Construction Materials Supply', marginX, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(104, 109, 118);
  doc.text('+251 911 71 54 87 · POS & Inventory Management', marginX, 48);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(55, 58, 64);
  doc.text(input.title, marginX, 68);

  let nextY = 82;
  if (input.subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(104, 109, 118);
    doc.text(input.subtitle, marginX, nextY);
    nextY += 14;
  }

  if (input.summaryItems && input.summaryItems.length > 0) {
    const summaryText = input.summaryItems
      .map((item) => `${item.label}: ${item.value}`)
      .join('   |   ');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(55, 58, 64);
    const wrapped = doc.splitTextToSize(summaryText, pageWidth - marginX * 2) as string[];
    doc.text(wrapped, marginX, nextY);
    nextY += wrapped.length * 11 + 6;
  }

  const columnStyles: Record<number, { halign: 'right' }> = {};
  if (input.rightAlignedColumns) {
    for (const colIndex of input.rightAlignedColumns) {
      columnStyles[colIndex] = { halign: 'right' };
    }
  }

  autoTable(doc, {
    startY: nextY + 4,
    margin: { left: marginX, right: marginX, bottom: 36 },
    head: [input.headers],
    body: input.rows.map((r) => r.map((cell) => String(cell ?? ''))),
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 5,
      textColor: [55, 58, 64],
      lineColor: [214, 216, 220],
      lineWidth: 0.4,
    },
    headStyles: {
      fillColor: [55, 58, 64],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    alternateRowStyles: {
      fillColor: [248, 249, 250],
    },
    columnStyles,
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(104, 109, 118);
      doc.text(
        `Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
        marginX,
        pageHeight - 16
      );
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}`,
        pageWidth - marginX,
        pageHeight - 16,
        { align: 'right' }
      );
    },
  });

  doc.save(ensureExtension(input.filename, '.pdf'));
}

export function downloadSaleReceiptPdf(sale: SaleRecord, currency = 'ETB') {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const marginX = 44;
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(55, 58, 64);
  doc.text('CIMEN Construction & Construction Materials Supply', marginX, 46);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(104, 109, 118);
  doc.text('+251 911 71 54 87 · Official POS Sales Receipt', marginX, 62);

  doc.setDrawColor(214, 216, 220);
  doc.line(marginX, 74, pageWidth - marginX, 74);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(55, 58, 64);
  doc.text(`Receipt: ${sale.receiptNumber}`, marginX, 94);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Date: ${sale.saleDate}`, pageWidth - marginX, 94, { align: 'right' });

  let infoY = 112;
  doc.text(
    `Type: ${sale.saleType === 'credit' ? 'Store Credit Sale' : sale.paymentMethod}   ·   Operator: ${sale.recordedByName}`,
    marginX,
    infoY
  );
  if (sale.customerName) {
    infoY += 15;
    doc.text(
      `${sale.saleType === 'credit' ? 'Nearby Store' : 'Customer'}: ${sale.customerName}${sale.customerPhone ? ` (${sale.customerPhone})` : ''}`,
      marginX,
      infoY
    );
  }
  if (sale.customerSite) {
    infoY += 15;
    doc.text(
      `${sale.saleType === 'credit' ? 'Store Location' : 'Delivery Site'}: ${sale.customerSite}`,
      marginX,
      infoY
    );
  }

  autoTable(doc, {
    startY: infoY + 18,
    margin: { left: marginX, right: marginX },
    head: [['SKU', 'Material', 'Qty', 'Unit Price', 'Line Total (Excl. VAT)']],
    body: sale.items.map((line) => [
      line.sku,
      line.name,
      `${line.quantity} ${line.unit}`,
      formatMoney(line.unitPrice, currency),
      formatMoney(line.lineSubtotal, currency),
    ]),
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: 6,
      textColor: [55, 58, 64],
      lineColor: [214, 216, 220],
      lineWidth: 0.4,
    },
    headStyles: {
      fillColor: [55, 58, 64],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
    },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 260) + 22;

  const totalsXLabel = pageWidth - marginX - 180;
  const totalsXVal = pageWidth - marginX;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(104, 109, 118);
  doc.text('Subtotal (Excl. VAT):', totalsXLabel, finalY);
  doc.text(formatMoney(sale.subtotal, currency), totalsXVal, finalY, { align: 'right' });

  doc.text('VAT (15%):', totalsXLabel, finalY + 16);
  doc.text(formatMoney(sale.vatAmount, currency), totalsXVal, finalY + 16, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(55, 58, 64);
  doc.text('Grand Total:', totalsXLabel, finalY + 36);
  doc.text(formatMoney(sale.totalAmount, currency), totalsXVal, finalY + 36, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(104, 109, 118);
  doc.text('Amount Paid:', totalsXLabel, finalY + 54);
  doc.text(formatMoney(sale.amountPaid, currency), totalsXVal, finalY + 54, { align: 'right' });

  if (sale.balanceDue > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(146, 64, 14);
    doc.text('Credit Balance Due:', totalsXLabel, finalY + 72);
    doc.text(formatMoney(sale.balanceDue, currency), totalsXVal, finalY + 72, {
      align: 'right',
    });
  }

  doc.save(`cimen-receipt-${sale.receiptNumber}.pdf`);
}
