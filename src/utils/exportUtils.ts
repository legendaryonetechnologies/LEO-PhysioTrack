import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { AppSettings, InvoiceRecord, ClientRecord, SessionDocRecord } from '../types/domain';
import { formatDisplayDate, formatInr } from './domainRules';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]) {
  const escapeCell = (val: string | number | boolean | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function exportToExcel(filename: string, sheetName: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]) {
  const data = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportTablePdf(
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][],
  settings: AppSettings,
  filename: string
) {
  const doc = new jsPDF({ orientation: headers.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(43, 126, 184);
  doc.rect(0, 0, pageWidth, 64, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(`${settings.productName} — ${title}`, 36, 30);
  doc.setFontSize(9);
  doc.text(`${settings.centreName} | ${subtitle} | DEMO`, 36, 48);

  if (settings.showDemoWatermark) {
    doc.setTextColor(220, 38, 38);
    doc.setFontSize(9);
    doc.text('DEMO DATA — NON-CLINICAL', pageWidth - 165, 30);
  }

  autoTable(doc, {
    startY: 84,
    head: [headers],
    body: rows.map((r) => r.map((c) => String(c ?? ''))),
    styles: { fontSize: 8.5, cellPadding: 5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [74, 124, 111], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [242, 247, 245] },
    margin: { left: 36, right: 36, bottom: 48 },
    didDrawPage: (data) => {
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(settings.printFooter, 36, pageHeight - 24, { maxWidth: pageWidth - 120 });
      doc.text(`Page ${data.pageNumber}`, pageWidth - 72, pageHeight - 24);
    },
  });

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export function exportInvoicePdf(invoice: InvoiceRecord, client: ClientRecord | undefined, settings: AppSettings) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();

  doc.setFillColor(43, 126, 184);
  doc.rect(0, 0, w, 78, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text(settings.productName, 40, 32);
  doc.setFontSize(10);
  doc.text(settings.centreName, 40, 49);
  doc.setFontSize(8.5);
  doc.text(settings.address, 40, 63);

  doc.setFontSize(14);
  doc.text('DEMO RECEIPT', w - 150, 34);
  doc.setFontSize(9.5);
  doc.text(invoice.refId, w - 150, 50);
  doc.text(`Status: ${invoice.status.toUpperCase()}`, w - 150, 64);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.text('Billed To (Synthetic Profile):', 40, 112);
  doc.setFont('helvetica', 'bold');
  doc.text(client?.alias ?? 'Unknown Client', 40, 128);
  doc.setFont('helvetica', 'normal');
  doc.text(`Ref: ${client?.refId ?? '—'} | ${client?.contactValue ?? ''}`, 40, 143);

  doc.text(`Issue Date: ${formatDisplayDate(invoice.issueDate)}`, w - 190, 112);
  doc.text(`Due Date: ${formatDisplayDate(invoice.dueDate)}`, w - 190, 127);
  doc.text(`Staff: ${invoice.assignedStaff}`, w - 190, 142);

  autoTable(doc, {
    startY: 168,
    head: [['Description', 'Charge', 'Discount', 'Net Amount']],
    body: [
      [
        invoice.description,
        formatInr(invoice.chargeInr),
        formatInr(invoice.discountInr),
        formatInr(invoice.netChargeInr),
      ],
    ],
    headStyles: { fillColor: [74, 124, 111], textColor: 255 },
    styles: { fontSize: 10, cellPadding: 8 },
    margin: { left: 40, right: 40 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 230;

  if (invoice.payments.length > 0) {
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Recorded Demo Payments', 40, finalY + 26);
    doc.setFont('helvetica', 'normal');

    autoTable(doc, {
      startY: finalY + 34,
      head: [['Date', 'Method', 'Reference', 'Amount', 'Status']],
      body: invoice.payments.map((p) => [
        formatDisplayDate(p.date),
        p.method,
        p.reference,
        formatInr(p.amountInr),
        p.reversed ? 'Reversed' : 'Posted (Demo)',
      ]),
      styles: { fontSize: 9, cellPadding: 5 },
      headStyles: { fillColor: [100, 116, 139], textColor: 255 },
      margin: { left: 40, right: 40 },
    });
  }

  const summaryY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? finalY) + 30;
  doc.setFontSize(11);
  doc.text(`Total Net Charge: ${formatInr(invoice.netChargeInr)}`, w - 210, summaryY);
  doc.text(`Total Paid (Demo): ${formatInr(invoice.paidInr)}`, w - 210, summaryY + 18);
  doc.setFont('helvetica', 'bold');
  doc.text(`Balance Due: ${formatInr(invoice.balanceInr)}`, w - 210, summaryY + 38);

  if (settings.showDemoWatermark) {
    doc.setTextColor(220, 38, 38);
    doc.setFontSize(22);
    doc.text('DEMO — NOT A REAL TAX INVOICE', 95, 500, { angle: 25 });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(settings.printFooter, 40, 790, { maxWidth: w - 80 });
  doc.text(`Powered by ${settings.companyName} | ${settings.tagline}`, 40, 810);

  doc.save(`${invoice.refId}-DEMO-Receipt.pdf`);
}

export function exportClientProgressPdf(
  client: ClientRecord,
  records: SessionDocRecord[],
  settings: AppSettings
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(74, 124, 111);
  doc.rect(0, 0, w, 66, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(`${settings.productName} — Session Progress Log (DEMO)`, 36, 30);
  doc.setFontSize(9.5);
  doc.text(`${client.alias} (${client.refId}) | Administrative Record Only`, 36, 48);

  autoTable(doc, {
    startY: 86,
    head: [['Date', 'Ref', 'Observed Metrics', 'Progress Label', 'Review', 'Notes']],
    body: records.map((r) => [
      formatDisplayDate(r.sessionDate),
      r.refId,
      r.observedMetrics.map((m) => `${m.label}: ${m.value} ${m.unit}`).join('; '),
      r.narrativeProgress,
      r.reviewStatus,
      r.notes.slice(0, 120),
    ]),
    styles: { fontSize: 8, cellPadding: 5 },
    headStyles: { fillColor: [43, 126, 184], textColor: 255 },
    margin: { left: 36, right: 36 },
  });

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(settings.printFooter, 36, 800, { maxWidth: w - 72 });
  doc.save(`${client.refId}-Progress-DEMO.pdf`);
}
