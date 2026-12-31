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

function drawReportHeader(
  pdf: jsPDF,
  title: string,
  subtitle: string,
  displayName: string,
  bannerLine: string
) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  pdf.setFillColor(16, 30, 50);
  pdf.rect(0, 0, pageWidth, 34, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text(title, 14, 15);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.text(subtitle, 14, 22);
  pdf.setFontSize(8);
  pdf.setTextColor(200, 214, 232);
  pdf.text(`Prepared for: ${displayName}  |  Generated: ${timestamp}`, 14, 28);

  pdf.setFillColor(220, 229, 247);
  pdf.roundedRect(14, 40, pageWidth - 28, 12, 2, 2, 'F');
  pdf.setTextColor(16, 30, 50);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.text('ILLUSTRATIVE ESTIMATE — NOT A GOVERNMENT FILING OR LEGAL ADVICE', 18, 45);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.text(bannerLine, 18, 49.5);
}

function drawReportFooterAndWatermark(pdf: jsPDF) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  pdf.setDrawColor(220, 226, 235);
  pdf.line(14, pageHeight - 16, pageWidth - 14, pageHeight - 16);
  pdf.setFontSize(7.5);
  pdf.setTextColor(120, 134, 154);
  pdf.text(
    'Noryva Financial Intelligence Platform — Illustrative tax report. Confirm final filings with a qualified tax advisor.',
    14,
    pageHeight - 10.5
  );
  pdf.setTextColor(220, 226, 235);
  pdf.setFontSize(30);
  pdf.setFont('helvetica', 'bold');
  pdf.text('ILLUSTRATIVE ESTIMATE', pageWidth / 2, pageHeight / 2 + 25, {
    align: 'center',
    angle: 32,
  });
}

export async function exportQuarterlyTaxReportPdf(params: {
  displayName: string;
  countryName: string;
  ruleVersion: string;
  taxYear: number;
  quarter: 1 | 2 | 3 | 4;
  currency: CurrencyCode;
  incomeTotal: number;
  expenseTotal: number;
  deductibleTotal: number;
  taxableBasis: number;
  estimatedTax: number;
  effectiveRate: number;
  recordCount: number;
  topCategories: Array<{ label: string; amount: number }>;
  notes: string[];
}): Promise<void> {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const qRanges: Record<1 | 2 | 3 | 4, string> = {
    1: 'Jan 1 – Mar 31',
    2: 'Apr 1 – Jun 30',
    3: 'Jul 1 – Sep 30',
    4: 'Oct 1 – Dec 31',
  };

  drawReportHeader(
    pdf,
    `Noryva Quarterly Tax Summary — Q${params.quarter} ${params.taxYear}`,
    `Reporting period: ${qRanges[params.quarter]}, ${params.taxYear}`,
    params.displayName,
    `Jurisdiction: ${params.countryName}  |  Rule Version: ${params.ruleVersion}  |  Currency: ${params.currency}  |  Records: ${params.recordCount}`
  );

  const kpis = [
    { label: `Q${params.quarter} Income`, value: formatCurrency(params.incomeTotal, params.currency), color: [22, 163, 74] },
    { label: `Q${params.quarter} Expenses`, value: formatCurrency(params.expenseTotal, params.currency), color: [16, 30, 50] },
    { label: 'Deductible Pool', value: formatCurrency(params.deductibleTotal, params.currency), color: [52, 120, 246] },
    { label: 'Est. Quarterly Tax', value: formatCurrency(params.estimatedTax, params.currency), color: [217, 119, 6] },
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
    pdf.setFontSize(10);
    pdf.text(kpi.value, x + 3, 73.5, { maxWidth: cardWidth - 6 });
  });

  let y = 90;
  pdf.setTextColor(16, 30, 50);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.text('Quarterly Tax Position Breakdown', 14, y);
  y += 6;

  const summaryRows = [
    ['Gross quarterly income', formatCurrency(params.incomeTotal, params.currency)],
    ['Total quarterly expenses', formatCurrency(params.expenseTotal, params.currency)],
    ['Deductible adjustments applied', formatCurrency(params.deductibleTotal, params.currency)],
    ['Estimated quarterly taxable basis', formatCurrency(params.taxableBasis, params.currency)],
    ['Illustrative estimated tax', formatCurrency(params.estimatedTax, params.currency)],
    ['Effective rate', `${params.effectiveRate.toFixed(1)}%`],
    ['Estimated net cash after tax', formatCurrency(params.incomeTotal - params.expenseTotal - params.estimatedTax, params.currency)],
  ];
  summaryRows.forEach(([label, value], i) => {
    pdf.setFillColor(i % 2 === 0 ? 250 : 244, i % 2 === 0 ? 251 : 246, i % 2 === 0 ? 253 : 250);
    pdf.rect(14, y - 4, pageWidth - 28, 7.5, 'F');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(51, 65, 85);
    pdf.text(label, 17, y + 1);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(15, 23, 42);
    pdf.text(value, pageWidth - 17, y + 1, { align: 'right' });
    y += 7.5;
  });

  y += 8;
  pdf.setTextColor(16, 30, 50);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.text('Top Categories in Quarter', 14, y);
  y += 6;
  if (params.topCategories.length === 0) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`No transactions logged in Q${params.quarter} ${params.taxYear}.`, 14, y);
    y += 8;
  } else {
    params.topCategories.slice(0, 6).forEach((cat) => {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(51, 65, 85);
      pdf.text(cat.label, 17, y);
      pdf.setFont('helvetica', 'bold');
      pdf.text(formatCurrency(cat.amount, params.currency), pageWidth - 17, y, { align: 'right' });
      y += 6;
    });
  }

  y += 6;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.setTextColor(16, 30, 50);
  pdf.text('Methodology & Rule Notes', 14, y);
  y += 5;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(71, 85, 105);
  for (const note of params.notes.slice(0, 4)) {
    const wrapped = pdf.splitTextToSize(`• ${note}`, pageWidth - 28);
    pdf.text(wrapped, 14, y);
    y += wrapped.length * 4.2 + 1;
  }

  drawReportFooterAndWatermark(pdf);
  pdf.save(
    `noryva-quarterly-tax-Q${params.quarter}-${params.taxYear}-${params.countryName.toLowerCase().replace(/\s+/g, '-')}.pdf`
  );
}

export async function exportAnnualTaxReportPdf(params: {
  displayName: string;
  countryName: string;
  ruleVersion: string;
  taxYear: number;
  currency: CurrencyCode;
  totalIncome: number;
  totalExpenses: number;
  deductibleTotal: number;
  taxableBasis: number;
  estimatedTax: number;
  effectiveRate: number;
  recordCount: number;
  quarters: Array<{
    quarter: string;
    income: number;
    expenses: number;
    estimatedTax: number;
    net: number;
  }>;
  topCategories: Array<{ label: string; amount: number }>;
  notes: string[];
}): Promise<void> {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();

  drawReportHeader(
    pdf,
    `Noryva Annual Tax Report — ${params.taxYear}`,
    `Full-year income, expenses, and illustrative tax schedule (${params.countryName})`,
    params.displayName,
    `Jurisdiction: ${params.countryName}  |  Tax Year: ${params.taxYear}  |  Rule Version: ${params.ruleVersion}  |  Currency: ${params.currency}`
  );

  const kpis = [
    { label: 'Annual Income', value: formatCurrency(params.totalIncome, params.currency), color: [22, 163, 74] },
    { label: 'Annual Expenses', value: formatCurrency(params.totalExpenses, params.currency), color: [16, 30, 50] },
    { label: 'Est. Annual Tax', value: formatCurrency(params.estimatedTax, params.currency), color: [217, 119, 6] },
    { label: 'Net Annual Cash', value: formatCurrency(params.totalIncome - params.totalExpenses - params.estimatedTax, params.currency), color: [52, 120, 246] },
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
    pdf.setFontSize(10);
    pdf.text(kpi.value, x + 3, 73.5, { maxWidth: cardWidth - 6 });
  });

  let y = 90;
  pdf.setTextColor(16, 30, 50);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.text('Quarter-by-Quarter Summary', 14, y);
  y += 6;

  // Table header
  pdf.setFillColor(16, 30, 50);
  pdf.rect(14, y - 4, pageWidth - 28, 7.5, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(8);
  pdf.text('Quarter', 17, y + 1);
  pdf.text('Income', 72, y + 1, { align: 'right' });
  pdf.text('Expenses', 110, y + 1, { align: 'right' });
  pdf.text('Est. Tax', 148, y + 1, { align: 'right' });
  pdf.text('Net Cash', pageWidth - 17, y + 1, { align: 'right' });
  y += 7.5;

  params.quarters.forEach((q, idx) => {
    pdf.setFillColor(idx % 2 === 0 ? 250 : 244, idx % 2 === 0 ? 251 : 246, idx % 2 === 0 ? 253 : 250);
    pdf.rect(14, y - 4, pageWidth - 28, 7.5, 'F');
    pdf.setTextColor(15, 23, 42);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.2);
    pdf.text(q.quarter, 17, y + 1);
    pdf.setFont('helvetica', 'normal');
    pdf.text(formatCurrency(q.income, params.currency), 72, y + 1, { align: 'right' });
    pdf.text(formatCurrency(q.expenses, params.currency), 110, y + 1, { align: 'right' });
    pdf.text(formatCurrency(q.estimatedTax, params.currency), 148, y + 1, { align: 'right' });
    pdf.text(formatCurrency(q.net, params.currency), pageWidth - 17, y + 1, { align: 'right' });
    y += 7.5;
  });

  y += 8;
  pdf.setTextColor(16, 30, 50);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text('Annual Calculation Overview', 14, y);
  y += 6;
  const overview = [
    ['Total records analysed', String(params.recordCount)],
    ['Deductible adjustments applied', formatCurrency(params.deductibleTotal, params.currency)],
    ['Taxable basis (after allowances)', formatCurrency(params.taxableBasis, params.currency)],
    ['Effective annual tax rate', `${params.effectiveRate.toFixed(1)}%`],
  ];
  overview.forEach(([k, v]) => {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(71, 85, 105);
    pdf.text(k, 17, y);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(15, 23, 42);
    pdf.text(v, pageWidth - 17, y, { align: 'right' });
    y += 6;
  });

  if (params.topCategories.length > 0) {
    y += 6;
    pdf.setTextColor(16, 30, 50);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.text('Top Categories (Annual)', 14, y);
    y += 6;
    params.topCategories.slice(0, 6).forEach((cat) => {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(51, 65, 85);
      pdf.text(cat.label, 17, y);
      pdf.setFont('helvetica', 'bold');
      pdf.text(formatCurrency(cat.amount, params.currency), pageWidth - 17, y, { align: 'right' });
      y += 5.8;
    });
  }

  y += 6;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.setTextColor(16, 30, 50);
  pdf.text('Methodology & Filing Notes', 14, y);
  y += 5;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(71, 85, 105);
  for (const note of params.notes.slice(0, 4)) {
    const wrapped = pdf.splitTextToSize(`• ${note}`, pageWidth - 28);
    pdf.text(wrapped, 14, y);
    y += wrapped.length * 4.2 + 1;
  }

  drawReportFooterAndWatermark(pdf);
  pdf.save(
    `noryva-annual-tax-report-${params.taxYear}-${params.countryName.toLowerCase().replace(/\s+/g, '-')}.pdf`
  );
}

export async function exportTaxReadyPackPdf(params: {
  displayName: string;
  accountMode: 'individual' | 'business';
  countryName: string;
  ruleVersion: string;
  taxYear: number;
  currency: CurrencyCode;
  totalIncome: number;
  totalExpenses: number;
  deductibleTotal: number;
  taxableBasis: number;
  estimatedTax: number;
  effectiveRate: number;
  receiptCount: number;
  formulaText: string;
  legalSource: string;
  lastChecked: string;
  receipts: Array<{ fileName: string; taxYear: number; deductibility: string; notes?: string }>;
  notes: string[];
}): Promise<void> {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  drawReportHeader(
    pdf,
    `Noryva Tax-Ready Report Pack — ${params.taxYear}`,
    `${params.accountMode === 'business' ? 'Business' : 'Individual'} preparation pack · ${params.countryName}`,
    params.displayName,
    `Rule: ${params.ruleVersion}  |  Source: ${params.legalSource}  |  Checked: ${params.lastChecked}`
  );

  let y = 60;
  const rows: Array<[string, string]> = [
    ['Account mode', params.accountMode === 'business' ? 'Business' : 'Individual'],
    ['Total income recorded', formatCurrency(params.totalIncome, params.currency)],
    ['Total expenses recorded', formatCurrency(params.totalExpenses, params.currency)],
    ['Potentially deductible pool', formatCurrency(params.deductibleTotal, params.currency)],
    ['Estimated taxable basis', formatCurrency(params.taxableBasis, params.currency)],
    ['Estimated tax payable', formatCurrency(params.estimatedTax, params.currency)],
    ['Effective rate', `${params.effectiveRate.toFixed(1)}%`],
    ['Receipts attached in Vault', `${params.receiptCount}`],
  ];

  pdf.setTextColor(16, 30, 50);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.text('1. Summary Totals & Tax Estimate', 14, y);
  y += 6;

  rows.forEach(([k, v], i) => {
    pdf.setFillColor(i % 2 === 0 ? 250 : 243, i % 2 === 0 ? 251 : 245, i % 2 === 0 ? 253 : 249);
    pdf.rect(14, y - 4, pageWidth - 28, 7.2, 'F');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(55, 65, 81);
    pdf.text(k, 17, y + 1);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(17, 20, 24);
    pdf.text(v, pageWidth - 17, y + 1, { align: 'right' });
    y += 7.2;
  });

  y += 8;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.setTextColor(16, 30, 50);
  pdf.text('2. Formula, Legal Source & Date Last Checked', 14, y);
  y += 5.5;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.2);
  pdf.setTextColor(65, 80, 102);
  const formulaLines = pdf.splitTextToSize(`Formula: ${params.formulaText}`, pageWidth - 28);
  pdf.text(formulaLines, 14, y);
  y += formulaLines.length * 4.3 + 2;
  pdf.text(`Legal source: ${params.legalSource}`, 14, y);
  y += 4.8;
  pdf.text(`Date last checked: ${params.lastChecked}`, 14, y);
  y += 8;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.setTextColor(16, 30, 50);
  pdf.text('3. Receipt Vault Index', 14, y);
  y += 5.5;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(65, 80, 102);

  if (params.receipts.length === 0) {
    pdf.text('No receipts stored in Receipt Vault for this pack yet.', 14, y);
    y += 6;
  } else {
    for (const r of params.receipts.slice(0, 18)) {
      if (y > pageHeight - 36) break;
      const line = `• ${r.fileName} (${r.taxYear} · ${r.deductibility.replace('_', ' ')})${r.notes ? ` — ${r.notes}` : ''}`;
      const wrapped = pdf.splitTextToSize(line, pageWidth - 28);
      pdf.text(wrapped, 14, y);
      y += wrapped.length * 4 + 1;
    }
  }

  y += 5;
  if (y < pageHeight - 34) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(16, 30, 50);
    pdf.text('4. Important Notes', 14, y);
    y += 4.8;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.8);
    pdf.setTextColor(80, 92, 110);
    for (const note of params.notes.slice(0, 4)) {
      if (y > pageHeight - 24) break;
      const wrapped = pdf.splitTextToSize(`• ${note}`, pageWidth - 28);
      pdf.text(wrapped, 14, y);
      y += wrapped.length * 4 + 1;
    }
  }

  drawReportFooterAndWatermark(pdf);
  pdf.save(`noryva-tax-ready-pack-${params.taxYear}-${params.countryName.toLowerCase().replace(/\s+/g, '-')}.pdf`);
}

export function exportReceiptIndexCsv(
  receipts: Array<{ fileName: string; taxYear: number; deductibility: string; fileSize: number; notes?: string; createdAt: string }>
): number {
  const headers = ['File Name', 'Tax Year', 'Deductibility', 'Size (Bytes)', 'Uploaded', 'Notes'];
  const rows = [headers.map(escapeCsvValue).join(',')];
  for (const r of receipts) {
    rows.push(
      [r.fileName, r.taxYear, r.deductibility, r.fileSize, r.createdAt.slice(0, 10), r.notes || '']
        .map(escapeCsvValue)
        .join(',')
    );
  }
  const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `noryva-receipt-index-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return receipts.length;
}


