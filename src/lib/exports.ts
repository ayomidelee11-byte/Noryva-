import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import type { CurrencyCode, ExpenseTransaction, IncomeTransaction } from '@/src/types';
import { formatCurrency } from '@/src/lib/currency';

function escapeCsvValue(val: string | number | boolean | undefined): string {
  const str = String(val ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTransactionsCsv(params: {
  income: IncomeTransaction[];
  expenses: ExpenseTransaction[];
  filename?: string;
}): number {
  const headers = [
    'Type',
    'Date',
    'Counterparty',
    'Category',
    'Amount',
    'Currency',
    'Payment Method',
    'Status',
    'Tax Deductibility',
    'Notes',
  ];

  const rows: string[] = [headers.map(escapeCsvValue).join(',')];

  for (const item of params.income) {
    rows.push(
      [
        'Income',
        item.date,
        item.source,
        item.category,
        item.amount.toFixed(2),
        item.currency,
        item.paymentMethod,
        item.status === 'verified' ? 'Verified' : 'Needs Review',
        'N/A',
        item.notes || '',
      ]
        .map(escapeCsvValue)
        .join(',')
    );
  }

  for (const item of params.expenses) {
    rows.push(
      [
        'Expense',
        item.date,
        item.vendor,
        item.category,
        (-item.amount).toFixed(2),
        item.currency,
        item.paymentMethod,
        item.status === 'verified' ? 'Verified' : 'Needs Review',
        item.deductibility,
        item.notes || item.receiptNote || '',
      ]
        .map(escapeCsvValue)
        .join(',')
    );
  }

  // UTF-8 BOM for Excel & Google Sheets compatibility
  const bom = '\uFEFF';
  const blob = new Blob([bom + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = params.filename || `noryva-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return params.income.length + params.expenses.length;
}

async function captureElementPngDataUrl(element: HTMLElement): Promise<string> {
  const computedBg =
    getComputedStyle(document.documentElement).getPropertyValue('--bg-canvas').trim() || '#F7F8FA';
  return toPng(element, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: computedBg,
    filter: (node) => {
      if (node instanceof HTMLElement && node.dataset.exportIgnore === 'true') {
        return false;
      }
      return true;
    },
  });
}

export async function exportDashboardPng(params: {
  targetElement: HTMLElement;
  filename?: string;
}): Promise<void> {
  const dataUrl = await captureElementPngDataUrl(params.targetElement);
  const link = document.createElement('a');
  link.download = params.filename || `noryva-dashboard-${new Date().toISOString().slice(0, 10)}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function exportSummaryPdf(params: {
  targetElement: HTMLElement | null;
  displayName: string;
  countryName: string;
  ruleVersion: string;
  taxYear: number;
  currency: CurrencyCode;
  totalIncome: number;
  totalExpenses: number;
  estimatedTax: number;
  netPosition: number;
  effectiveRate: number;
  recordCount: number;
  assumptions: string[];
}): Promise<void> {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  // Header band
  pdf.setFillColor(16, 30, 50);
  pdf.rect(0, 0, pageWidth, 34, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  pdf.text('Noryva', 14, 15);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text('Financial Intelligence & Tax Position Summary', 14, 22);
  pdf.setFontSize(8.5);
  pdf.setTextColor(200, 214, 232);
  pdf.text(`Prepared for: ${params.displayName}  |  Generated: ${timestamp}`, 14, 28);

  // Subtle watermark disclaimer band
  pdf.setFillColor(220, 229, 247);
  pdf.roundedRect(14, 40, pageWidth - 28, 12, 2, 2, 'F');
  pdf.setTextColor(16, 30, 50);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.text('ILLUSTRATIVE ESTIMATE — NOT A GOVERNMENT FILING OR LEGAL ADVICE', 18, 45.5);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.text(
    `Jurisdiction: ${params.countryName}  |  Tax Year: ${params.taxYear}  |  Rule Version: ${params.ruleVersion}  |  Currency: ${params.currency}`,
    18,
    50
  );

  // KPI Grid
  const kpis = [
    { label: 'Total Income', value: formatCurrency(params.totalIncome, params.currency), color: [22, 163, 74] },
    { label: 'Total Expenses', value: formatCurrency(params.totalExpenses, params.currency), color: [16, 30, 50] },
    { label: 'Est. Tax Position', value: formatCurrency(params.estimatedTax, params.currency), color: [217, 119, 6] },
    { label: 'Net Position', value: formatCurrency(params.netPosition, params.currency), color: [52, 120, 246] },
  ];

  const cardWidth = (pageWidth - 28 - 9) / 4;
  kpis.forEach((kpi, idx) => {
    const x = 14 + idx * (cardWidth + 3);
    pdf.setFillColor(247, 249, 252);
    pdf.setDrawColor(218, 226, 236);
    pdf.roundedRect(x, 58, cardWidth, 22, 2, 2, 'FD');
    pdf.setTextColor(90, 105, 126);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.text(kpi.label, x + 3, 64.5);
    pdf.setTextColor(kpi.color[0], kpi.color[1], kpi.color[2]);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10.5);
    pdf.text(kpi.value, x + 3, 73.5, { maxWidth: cardWidth - 6 });
  });

  let cursorY = 88;

  // Embedded dashboard snapshot
  if (params.targetElement) {
    try {
      const imgData = await captureElementPngDataUrl(params.targetElement);
      const props = pdf.getImageProperties(imgData);
      const maxImgW = pageWidth - 28;
      const imgH = Math.min(115, (props.height * maxImgW) / props.width);
      pdf.setTextColor(16, 30, 50);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.text('Dashboard Visual Snapshot', 14, cursorY);
      cursorY += 4;
      pdf.setDrawColor(218, 226, 236);
      pdf.rect(14, cursorY, maxImgW, imgH);
      pdf.addImage(imgData, 'PNG', 14, cursorY, maxImgW, imgH);
      cursorY += imgH + 10;
    } catch {
      // Proceed gracefully with structured text report if snapshot cannot be captured
    }
  }

  // Assumptions & notes
  if (cursorY < pageHeight - 55) {
    pdf.setTextColor(16, 30, 50);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.text('Key Assumptions & Methodology', 14, cursorY);
    cursorY += 6;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(65, 80, 102);

    const lines = [
      `Records included in report: ${params.recordCount}`,
      `Effective illustrative tax rate: ${params.effectiveRate.toFixed(1)}% of declared income`,
      ...params.assumptions,
    ];
    for (const line of lines) {
      const wrapped = pdf.splitTextToSize(`• ${line}`, pageWidth - 28);
      pdf.text(wrapped, 14, cursorY);
      cursorY += wrapped.length * 4.6 + 1.5;
    }
  }

  // Footer
  pdf.setDrawColor(220, 226, 235);
  pdf.line(14, pageHeight - 16, pageWidth - 14, pageHeight - 16);
  pdf.setFontSize(7.5);
  pdf.setTextColor(120, 134, 154);
  pdf.text(
    'Noryva Financial Intelligence Platform — Illustrative estimate watermark. Verify final obligations with a qualified tax professional.',
    14,
    pageHeight - 10.5
  );

  // Diagonal subtle watermark
  pdf.setTextColor(215, 222, 232);
  pdf.setFontSize(34);
  pdf.setFont('helvetica', 'bold');
  pdf.text('ILLUSTRATIVE ESTIMATE', pageWidth / 2, pageHeight / 2 + 20, {
    align: 'center',
    angle: 32,
  });

  pdf.save(`noryva-summary-${params.countryName.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
