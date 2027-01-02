import { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileDown,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { CountryFlag } from '@/src/components/CountryFlag';
import {
  CashflowLineChart,
  ColumnComparisonChart,
  DoughnutAllocationChart,
  FunnelWaterfallChart,
  RankedBarChart,
  SparklineKpiStrip,
} from '@/src/components/charts/TaxAnalyticsCharts';
import {
  buildAllocationDoughnut,
  buildContinuousLineSeries,
  buildFunnelStages,
  buildMultiCountryColumns,
  buildQuarterlyTaxColumns,
  buildReliefAndStreamBars,
  buildTaxSparklines,
} from '@/src/components/charts/chartData';
import { formatCurrency } from '@/src/lib/currency';
import {
  DEFAULT_CALCULATOR_COUNTRY,
  INDICATIVE_NGN_RATES,
  TAX_PROFILES,
  TAX_PROFILES_BY_CODE,
  computeStatutoryTax,
  convertAmountToNgn,
  getDefaultAdjustments,
  mapCountryToProfileCode,
  type CalculatorAdjustments,
  type CalculatorCountryCode,
} from '@/src/lib/taxProfiles';
import type { CountryCode, CurrencyCode } from '@/src/types';

export interface TaxSheetRow {
  id: string;
  label: string;
  income: number;
  deduction: number;
  taxRate: number;
}

type SortKey = 'label' | 'income' | 'taxableAmount' | 'deduction' | 'taxRate' | 'taxPayable' | 'netBalance';

interface TaxAnalysisSheetProps {
  initialRows?: TaxSheetRow[];
  initialCountry?: CountryCode | CalculatorCountryCode | '' | null;
  initialCurrency?: CurrencyCode | '';
  compactHeader?: boolean;
  complianceScore?: number;
}

export function TaxAnalysisSheet({
  initialRows,
  initialCountry = DEFAULT_CALCULATOR_COUNTRY,
  compactHeader = false,
  complianceScore = 88,
}: TaxAnalysisSheetProps) {
  const startCode = mapCountryToProfileCode(initialCountry || null);
  const startProfile = startCode ? TAX_PROFILES_BY_CODE[startCode] : null;
  const startingRows = initialRows && initialRows.length > 0 ? initialRows : startProfile?.sampleRows ?? [];
  const startingGross = startingRows.reduce((s, r) => s + (Number(r.income) || 0), 0);

  const [activeJurisdiction, setActiveJurisdiction] = useState<CalculatorCountryCode | null>(startCode);
  const currentCalendarYear = new Date().getFullYear();
  const availableYears = useMemo(
    () => [
      currentCalendarYear - 2,
      currentCalendarYear - 1,
      currentCalendarYear,
      currentCalendarYear + 1,
      currentCalendarYear + 2,
    ],
    [currentCalendarYear]
  );
  const [selectedTaxYear, setSelectedTaxYear] = useState<number>(currentCalendarYear);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [rows, setRows] = useState<TaxSheetRow[]>(startingRows);
  const [adjustments, setAdjustments] = useState<CalculatorAdjustments>(() =>
    getDefaultAdjustments(startingGross)
  );
  const [convertToNgn, setConvertToNgn] = useState(false);
  const [showBands, setShowBands] = useState(false);
  const [columnMode, setColumnMode] = useState<'quarterly' | 'countries'>('countries');
  const [barMode, setBarMode] = useState<'reliefs' | 'streams'>('reliefs');

  const [sortKey, setSortKey] = useState<SortKey>('income');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Keep activeJurisdiction aligned if parent prop changes (e.g. /tax?country= query navigation)
  useEffect(() => {
    const mapped = mapCountryToProfileCode(initialCountry || null);
    setActiveJurisdiction(mapped);
    if (!mapped) {
      if (!initialRows || initialRows.length === 0) setRows([]);
      setConvertToNgn(false);
      return;
    }
    if (!initialRows || initialRows.length === 0) {
      const nextProfile = TAX_PROFILES_BY_CODE[mapped];
      setRows(nextProfile.sampleRows.map((r) => ({ ...r })));
      const nextGross = nextProfile.sampleRows.reduce((s, r) => s + r.income, 0);
      setAdjustments(getDefaultAdjustments(nextGross));
    }
    if (mapped === 'NG') setConvertToNgn(false);
  }, [initialCountry]);

  const profile = activeJurisdiction ? TAX_PROFILES_BY_CODE[activeJurisdiction] : null;
  const isNgSelected = activeJurisdiction === 'NG';

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!dropdownOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [dropdownOpen]);

  const handleSelectCountry = (nextCode: CalculatorCountryCode) => {
    setDropdownOpen(false);
    if (nextCode === activeJurisdiction) return;
    const nextProfile = TAX_PROFILES_BY_CODE[nextCode];
    setActiveJurisdiction(nextCode);
    setRows(nextProfile.sampleRows.map((r) => ({ ...r })));
    const nextGross = nextProfile.sampleRows.reduce((s, r) => s + r.income, 0);
    setAdjustments(getDefaultAdjustments(nextGross));
    if (nextCode === 'NG') setConvertToNgn(false);
    setShowBands(false);

    // Keep /tax or /tax-calculator query param synced cleanly with activeJurisdiction
    const path = window.location.pathname;
    if (path === '/tax' || path === '/tax-calculator') {
      window.history.replaceState({}, '', `${path}?country=${nextCode.toLowerCase()}`);
    }
  };

  const computedRows = useMemo(() => {
    return rows.map((row) => {
      const income = Math.max(0, Number(row.income) || 0);
      const deduction = Math.max(0, Math.min(income, Number(row.deduction) || 0));
      const taxRate = Math.max(0, Math.min(100, Number(row.taxRate) || 0));
      const taxableAmount = Math.max(0, income - deduction);
      const taxPayable = taxableAmount * (taxRate / 100);
      const netBalance = income - deduction - taxPayable;
      return {
        ...row,
        income,
        deduction,
        taxRate,
        taxableAmount,
        taxPayable,
        netBalance,
      };
    });
  }, [rows]);

  const sortedRows = useMemo(() => {
    const copy = [...computedRows];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortDir === 'asc' ? Number(av) - Number(bv) : Number(bv) - Number(av);
    });
    return copy;
  }, [computedRows, sortKey, sortDir]);

  const sheetTotals = useMemo(() => {
    const sum = computedRows.reduce(
      (acc, r) => {
        acc.income += r.income;
        acc.deduction += r.deduction;
        acc.taxableAmount += r.taxableAmount;
        acc.taxPayable += r.taxPayable;
        acc.netBalance += r.netBalance;
        return acc;
      },
      { income: 0, deduction: 0, taxableAmount: 0, taxPayable: 0, netBalance: 0 }
    );
    const effectiveRate = sum.taxableAmount > 0 ? (sum.taxPayable / sum.taxableAmount) * 100 : 0;
    const taxSaved = computedRows.reduce((acc, r) => acc + r.deduction * (r.taxRate / 100), 0);
    return { ...sum, effectiveRate, taxSaved };
  }, [computedRows]);

  const statutoryResult = useMemo(
    () => (profile ? computeStatutoryTax(profile, sheetTotals.income, sheetTotals.deduction, adjustments) : null),
    [profile, sheetTotals.income, sheetTotals.deduction, adjustments]
  );

  // Sync NG auto pension/NHF helper buttons to current gross income
  const applyNgDefaultPension = () => {
    if (!profile) return;
    setAdjustments((prev) => ({
      ...prev,
      ngPensionEnabled: true,
      ngPensionAmount: Math.round(sheetTotals.income * (profile.pensionDefaultRate ?? 0.08)),
    }));
  };

  const applyNgDefaultNhf = () => {
    if (!profile) return;
    setAdjustments((prev) => ({
      ...prev,
      ngNhfEnabled: true,
      ngNhfAmount: Math.round(sheetTotals.income * (profile.nhfDefaultRate ?? 0.025)),
    }));
  };

  if (!profile || !statutoryResult) {
    return (
      <div className="w-full max-w-full min-w-0 bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl p-6 sm:p-8 space-y-5">
        <div>
          {!compactHeader && <p className="eyebrow-label mb-1">Interactive Spreadsheet Model</p>}
          <h3 className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)]">
            Select your country
          </h3>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
            Choose a country below to load only its currency, tax brackets, reliefs, and Excel exports. No country is preselected.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {TAX_PROFILES.map((tp) => (
            <button
              key={tp.code}
              type="button"
              onClick={() => handleSelectCountry(tp.code)}
              className="flex items-center gap-3 p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel-subtle)] hover:border-[#CCFF33] text-left transition-colors cursor-pointer"
            >
              <CountryFlag code={tp.code} className="w-6 h-4 rounded-[2px] shrink-0" />
              <span className="min-w-0">
                <span className="block text-sm font-bold text-[var(--text-primary)] truncate">
                  {tp.countryName}
                </span>
                <span className="block text-[11px] text-[var(--text-secondary)] truncate">
                  {tp.currency} ({tp.symbol}) · {tp.taxYear}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const isPrimaryNg = isNgSelected;

  const fmt = (val: number) =>
    formatCurrency(val, profile.currency, { showDecimals: profile.decimals > 0 });

  const fmtNgn = (val: number) =>
    formatCurrency(convertAmountToNgn(val, profile.currency), 'NGN', { showDecimals: false });

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'label' ? 'asc' : 'desc');
    }
  };

  const updateCell = (id: string, field: 'label' | 'income' | 'deduction' | 'taxRate', value: string) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        if (field === 'label') return { ...row, label: value.slice(0, 80) };
        const numeric = Number(value);
        return { ...row, [field]: Number.isFinite(numeric) ? numeric : 0 };
      })
    );
  };

  const addRow = () => {
    const defaultIncome =
      profile.code === 'NG' ? 2000000 : profile.code === 'CN' ? 40000 : 12000;
    const defaultDeduction =
      profile.code === 'NG' ? 160000 : profile.code === 'CN' ? 4000 : 1500;
    const defaultRate = profile.code === 'NG' ? 18 : profile.code === 'CN' ? 10 : 20;
    setRows((prev) => [
      ...prev,
      {
        id: `r_${Date.now()}`,
        label: 'New Income Stream',
        income: defaultIncome,
        deduction: defaultDeduction,
        taxRate: defaultRate,
      },
    ]);
  };

  const deleteRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const resetRows = () => {
    const base =
      activeJurisdiction === startCode && initialRows && initialRows.length > 0
        ? initialRows
        : profile.sampleRows.map((r) => ({ ...r }));
    setRows(base);
    const gross = base.reduce((s, r) => s + (Number(r.income) || 0), 0);
    setAdjustments(getDefaultAdjustments(gross));
  };

  const showExportFeedback = (msg: string) => {
    setExportNotice(msg);
    window.setTimeout(() => setExportNotice(null), 3500);
  };

  const ngnRate = INDICATIVE_NGN_RATES[profile.currency] ?? 1;

  const buildMetadataRows = (): Array<Array<string | number>> => {
    const meta: Array<Array<string | number>> = [
      ['Noryva Tax Analysis Workbook', `${profile.countryName} (${profile.code})`],
      ['Jurisdiction / Rule', `${profile.countryName} · ${profile.actTitle} (${profile.ruleVersion})`],
      ['Currency', `${profile.currency} (${profile.symbol})`],
      ['Tax Year', selectedTaxYear],
      ['Generated', new Date().toISOString().slice(0, 10)],
      ['Disclaimer', `Non-advisory estimate only; verify against ${profile.authorityName} before filing.`],
    ];
    if (convertToNgn && !isPrimaryNg) {
      meta.push([
        'Indicative FX Reference',
        `1 ${profile.currency} ≈ ₦${ngnRate.toLocaleString('en-US')} (indicative rate only — not an official filing figure)`,
      ]);
    }
    meta.push([]);
    return meta;
  };

  const buildCsvAoA = () => {
    const h = profile.excelHeaders;
    const header = [
      h.stream,
      `${h.income} (${profile.currency})`,
      `${h.deduction} (${profile.currency})`,
      `${h.taxable} (${profile.currency})`,
      h.rate,
      `${h.tax} (${profile.currency})`,
      `${h.net} (${profile.currency})`,
      ...(convertToNgn && !isPrimaryNg ? ['Net Equivalent (NGN, Indicative)'] : []),
    ];
    const body = sortedRows.map((r) => [
      r.label,
      profile.decimals === 0 ? Math.round(r.income) : Number(r.income.toFixed(2)),
      profile.decimals === 0 ? Math.round(r.deduction) : Number(r.deduction.toFixed(2)),
      profile.decimals === 0 ? Math.round(r.taxableAmount) : Number(r.taxableAmount.toFixed(2)),
      Number(r.taxRate.toFixed(2)),
      profile.decimals === 0 ? Math.round(r.taxPayable) : Number(r.taxPayable.toFixed(2)),
      profile.decimals === 0 ? Math.round(r.netBalance) : Number(r.netBalance.toFixed(2)),
      ...(convertToNgn && !isPrimaryNg ? [Math.round(r.netBalance * ngnRate)] : []),
    ]);
    const totalRow = [
      'TOTAL / EFFECTIVE',
      profile.decimals === 0 ? Math.round(sheetTotals.income) : Number(sheetTotals.income.toFixed(2)),
      profile.decimals === 0 ? Math.round(sheetTotals.deduction) : Number(sheetTotals.deduction.toFixed(2)),
      profile.decimals === 0 ? Math.round(sheetTotals.taxableAmount) : Number(sheetTotals.taxableAmount.toFixed(2)),
      Number(sheetTotals.effectiveRate.toFixed(2)),
      profile.decimals === 0 ? Math.round(sheetTotals.taxPayable) : Number(sheetTotals.taxPayable.toFixed(2)),
      profile.decimals === 0 ? Math.round(sheetTotals.netBalance) : Number(sheetTotals.netBalance.toFixed(2)),
      ...(convertToNgn && !isPrimaryNg ? [Math.round(sheetTotals.netBalance * ngnRate)] : []),
    ];

    const summaryBlock: Array<Array<string | number>> = [
      [],
      ['STATUTORY PROGRESSIVE ESTIMATE SUMMARY'],
      ['Gross Annual Income', statutoryResult.grossIncome],
      ['Standard Zero-Rate / Allowance', statutoryResult.standardAllowance],
      ['Total Statutory Reliefs Applied', statutoryResult.statutoryReliefs],
      ...(profile.code === 'NG' ? [['Rent Relief Applied (20%, max ₦500,000)', statutoryResult.rentReliefApplied]] : []),
      ['Taxable / Chargeable Income', statutoryResult.taxableIncome],
      ['Estimated Statutory Tax', statutoryResult.totalTax],
      ['Effective Rate (%)', Number(statutoryResult.effectiveRate.toFixed(2))],
      ['Estimated Net Income', statutoryResult.netIncome],
    ];
    if (statutoryResult.citEligibility) {
      summaryBlock.push([
        'Small-Company CIT Check',
        statutoryResult.citEligibility.isSmallCompanyExempt
          ? 'Eligible for 0% CIT exemption'
          : 'Standard CIT threshold exceeded',
      ]);
    }

    return [...buildMetadataRows(), header, ...body, totalRow, ...summaryBlock];
  };

  const exportXlsx = () => {
    const meta = buildMetadataRows();
    const h = profile.excelHeaders;
    const headerRowIdx = meta.length + 1; // 1-indexed Excel row
    const firstDataRow = headerRowIdx + 1;
    const lastDataRow = headerRowIdx + sortedRows.length;
    const totalRowIdx = lastDataRow + 1;

    const header = [
      h.stream,
      `${h.income} (${profile.currency})`,
      `${h.deduction} (${profile.currency})`,
      `${h.taxable} (${profile.currency})`,
      h.rate,
      `${h.tax} (${profile.currency})`,
      `${h.net} (${profile.currency})`,
      ...(convertToNgn && !isPrimaryNg ? ['Net Equivalent (NGN)'] : []),
    ];

    const ws = XLSX.utils.aoa_to_sheet([...meta, header]);

    // Write rows with real Excel formulas
    sortedRows.forEach((r, idx) => {
      const rowNum = firstDataRow + idx;
      XLSX.utils.sheet_add_aoa(
        ws,
        [[r.label, r.income, r.deduction, null, r.taxRate, null, null]],
        { origin: `A${rowNum}` }
      );
      ws[`D${rowNum}`] = { t: 'n', f: `MAX(0,B${rowNum}-C${rowNum})`, v: r.taxableAmount };
      ws[`F${rowNum}`] = { t: 'n', f: `D${rowNum}*(E${rowNum}/100)`, v: r.taxPayable };
      ws[`G${rowNum}`] = { t: 'n', f: `D${rowNum}-F${rowNum}`, v: r.netBalance };
      if (convertToNgn && !isPrimaryNg) {
        ws[`H${rowNum}`] = { t: 'n', f: `ROUND(G${rowNum}*${ngnRate},0)`, v: Math.round(r.netBalance * ngnRate) };
      }
    });

    // Totals row with SUM formulas
    XLSX.utils.sheet_add_aoa(ws, [['TOTAL / EFFECTIVE']], { origin: `A${totalRowIdx}` });
    ws[`B${totalRowIdx}`] = { t: 'n', f: `SUM(B${firstDataRow}:B${lastDataRow})`, v: sheetTotals.income };
    ws[`C${totalRowIdx}`] = { t: 'n', f: `SUM(C${firstDataRow}:C${lastDataRow})`, v: sheetTotals.deduction };
    ws[`D${totalRowIdx}`] = { t: 'n', f: `SUM(D${firstDataRow}:D${lastDataRow})`, v: sheetTotals.taxableAmount };
    ws[`E${totalRowIdx}`] = {
      t: 'n',
      f: `IF(D${totalRowIdx}>0,(F${totalRowIdx}/D${totalRowIdx})*100,0)`,
      v: Number(sheetTotals.effectiveRate.toFixed(2)),
    };
    ws[`F${totalRowIdx}`] = { t: 'n', f: `SUM(F${firstDataRow}:F${lastDataRow})`, v: sheetTotals.taxPayable };
    ws[`G${totalRowIdx}`] = { t: 'n', f: `SUM(G${firstDataRow}:G${lastDataRow})`, v: sheetTotals.netBalance };
    if (convertToNgn && !isPrimaryNg) {
      ws[`H${totalRowIdx}`] = {
        t: 'n',
        f: `SUM(H${firstDataRow}:H${lastDataRow})`,
        v: Math.round(sheetTotals.netBalance * ngnRate),
      };
    }

    // Append statutory summary block below totals
    const summaryStart = totalRowIdx + 2;
    const summaryData: Array<Array<string | number>> = [
      ['STATUTORY ESTIMATE SUMMARY', `${profile.countryName} (${profile.code}) — ${profile.taxYear}`],
      ['Gross Annual Income', statutoryResult.grossIncome],
      ['Zero-Rate Band / Standard Allowance', statutoryResult.standardAllowance],
      ['Statutory Reliefs Applied', statutoryResult.statutoryReliefs],
      ...(profile.code === 'NG'
        ? [['Rent Relief Applied (20%, cap ₦500,000)', statutoryResult.rentReliefApplied]]
        : []),
      ['Chargeable / Taxable Income', statutoryResult.taxableIncome],
      ['Primary Progressive Tax', statutoryResult.primaryTax],
      ...(statutoryResult.secondaryTaxLabel
        ? [[statutoryResult.secondaryTaxLabel, statutoryResult.secondaryTax]]
        : []),
      ['Total Estimated Statutory Tax', statutoryResult.totalTax],
      ['Effective Rate (%)', Number(statutoryResult.effectiveRate.toFixed(2))],
      ['Estimated Net Income', statutoryResult.netIncome],
      ...(statutoryResult.citEligibility
        ? [['Small-Company CIT Check', statutoryResult.citEligibility.summary]]
        : []),
    ];
    XLSX.utils.sheet_add_aoa(ws, summaryData, { origin: `A${summaryStart}` });

    // Update sheet range manually so Excel includes appended formula cells
    const lastCol = convertToNgn && !isPrimaryNg ? 7 : 6;
    ws['!ref'] = XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: summaryStart + summaryData.length, c: lastCol },
    });
    ws['!cols'] = [
      { wch: 36 },
      { wch: 20 },
      { wch: 22 },
      { wch: 20 },
      { wch: 16 },
      { wch: 20 },
      { wch: 20 },
      ...(convertToNgn && !isPrimaryNg ? [{ wch: 22 }] : []),
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `${profile.code} ${selectedTaxYear}`);
    XLSX.writeFile(wb, `noryva-tax-analysis-${profile.code}-${selectedTaxYear}-${new Date().toISOString().slice(0, 10)}.xlsx`);
    showExportFeedback(`Exported ${profile.countryName} (${profile.code}) Excel workbook (.xlsx) with live formulas.`);
  };

  const exportCsv = () => {
    const aoa = buildCsvAoA();
    const csv = aoa
      .map((row) =>
        row
          .map((cell) => {
            const s = String(cell ?? '');
            return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(',')
      )
      .join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `noryva-tax-analysis-${profile.code}-${selectedTaxYear}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showExportFeedback(`Exported ${profile.countryName} (${profile.code}) UTF-8 CSV spreadsheet.`);
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3.5 h-3.5 opacity-45 shrink-0" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-[#EAB308] shrink-0" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-[#EAB308] shrink-0" />
    );
  };

  const h = profile.excelHeaders;
  const columns: Array<{ key: SortKey; label: string; align: 'left' | 'right' }> = [
    { key: 'label', label: h.stream, align: 'left' },
    { key: 'income', label: h.income, align: 'right' },
    { key: 'taxableAmount', label: h.taxable, align: 'right' },
    { key: 'deduction', label: h.deduction, align: 'right' },
    { key: 'taxRate', label: h.rate, align: 'right' },
    { key: 'taxPayable', label: h.tax, align: 'right' },
    { key: 'netBalance', label: h.net, align: 'right' },
  ];

  const rentReliefCap = profile.rentReliefCap ?? 500000;
  const rentReliefPreview = Math.min(Math.max(0, adjustments.ngAnnualRent) * (profile.rentReliefRate ?? 0.2), rentReliefCap);

  return (
    <div className="w-full max-w-full min-w-0 bg-[var(--bg-panel)] border border-[var(--border-hairline)] rounded-2xl overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 sm:p-5 border-b border-[var(--border-hairline)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          {!compactHeader && (
            <p className="eyebrow-label mb-1">Interactive Spreadsheet Model</p>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Tax Analysis Grid
            </h3>
            <span className="text-xs font-medium text-[var(--text-secondary)] tabular-nums">
              {profile.currency} ({profile.symbol}) · {selectedTaxYear}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Select your country and tax year to model brackets, reliefs, and Excel exports using only that country&apos;s rules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Dynamic Tax Year Selector */}
          <label className="sr-only" htmlFor="noryva-tax-year-select">Select tax year</label>
          <select
            id="noryva-tax-year-select"
            value={selectedTaxYear}
            onChange={(e) => setSelectedTaxYear(Number(e.target.value))}
            aria-label="Select tax year"
            className="h-9 px-2.5 text-xs font-semibold tabular-nums rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent-cobalt)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)] cursor-pointer shrink-0"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>

          {/* Compact Country Switcher Pill */}
          <div ref={dropdownRef} className="relative">
            <button
              type="button"
              onClick={() => setDropdownOpen((o) => !o)}
              aria-haspopup="listbox"
              aria-expanded={dropdownOpen}
              aria-label="Select tax jurisdiction"
              className="h-9 pl-2.5 pr-2 inline-flex items-center gap-2 text-xs font-semibold rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent-cobalt)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CountryFlag code={profile.code} />
              <span>{profile.countryName} ({profile.code})</span>
              <ChevronDown className={`w-3.5 h-3.5 text-[var(--text-secondary)] transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {dropdownOpen && (
              <div
                role="listbox"
                aria-label="Tax jurisdictions"
                className="absolute left-0 lg:left-auto lg:right-0 top-11 z-40 w-64 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-hairline)] shadow-xl overflow-hidden py-1"
              >
                {TAX_PROFILES.map((p) => {
                  const selected = p.code === activeJurisdiction;
                  return (
                    <button
                      key={p.code}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => handleSelectCountry(p.code)}
                      className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#EAB308]/12 text-[var(--text-primary)]'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-panel-subtle)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <CountryFlag code={p.code} />
                        <span className="min-w-0">
                          <span className="font-semibold block leading-tight">
                            {p.countryName}{' '}
                            <span className="text-[var(--text-secondary)] font-normal">({p.code})</span>
                          </span>
                          <span className="text-[11px] text-[var(--text-secondary)] block truncate">
                            {p.currency} ({p.symbol}) · {p.taxYear}
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={addRow}
            className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium bg-[var(--bg-canvas)] hover:bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Row
          </button>

          <button
            type="button"
            onClick={resetRows}
            aria-label="Reset country preset rows"
            title="Reset preset rows"
            className="h-9 px-2.5 inline-flex items-center justify-center bg-[var(--bg-canvas)] hover:bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={exportCsv}
            className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-semibold bg-[var(--bg-canvas)] hover:bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5 text-[#10B981]" />
            .csv
          </button>

          <button
            type="button"
            onClick={exportXlsx}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold bg-[#EAB308] hover:bg-[#CA8A04] text-[#0F172A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export .xlsx
          </button>
        </div>
      </div>

      {/* Year-Stamped Authority Disclaimer Bar */}
      <div className="px-5 py-2.5 bg-[var(--bg-panel-subtle)] border-b border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs">
        <span className="inline-flex items-start gap-2 text-[var(--text-secondary)]">
          <AlertCircle className="w-3.5 h-3.5 text-[#EAB308] shrink-0 mt-0.5" />
          <span>
            <strong className="text-[var(--text-primary)] font-semibold">{selectedTaxYear} · {profile.actTitle}.</strong>{' '}
            {profile.authorityDisclaimer}
          </span>
        </span>
        {convertToNgn && !isPrimaryNg && (
          <span className="text-[11px] font-medium text-[#D97706] dark:text-[#FBBF24] sm:whitespace-nowrap shrink-0 tabular-nums">
            Indicative FX: 1 {profile.currency} ≈ ₦{ngnRate.toLocaleString('en-US')} (not official)
          </span>
        )}
      </div>

      {/* Export Notice */}
      {exportNotice && (
        <div className="px-5 py-2 bg-[#10B981]/12 border-b border-[var(--border-hairline)] text-xs font-medium text-[#10B981]">
          {exportNotice}
        </div>
      )}

      {/* Country-Specific Statutory Reliefs & Presets Panel */}
      <div className="p-5 border-b border-[var(--border-hairline)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="eyebrow-label">
            {profile.countryName} ({profile.code}) Statutory Inputs &amp; Reliefs
          </p>
          <button
            type="button"
            onClick={() => setShowBands((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-cobalt)] hover:underline cursor-pointer self-start sm:self-auto"
          >
            {showBands ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            {showBands ? 'Hide' : 'View'} {selectedTaxYear} progressive band breakdown
          </button>
        </div>

        {/* NG: Nigeria Tax Act 2025 Inputs */}
        {profile.code === 'NG' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={adjustments.ngPensionEnabled}
                      onChange={(e) => setAdjustments((p) => ({ ...p, ngPensionEnabled: e.target.checked }))}
                      className="accent-[#EAB308]"
                    />
                    Pension Relief (₦)
                  </label>
                  <button
                    type="button"
                    onClick={applyNgDefaultPension}
                    className="text-[11px] text-[var(--accent-cobalt)] hover:underline cursor-pointer"
                  >
                    Set 8%
                  </button>
                </div>
                <input
                  type="number"
                  min="0"
                  step="50000"
                  disabled={!adjustments.ngPensionEnabled}
                  value={adjustments.ngPensionAmount}
                  onChange={(e) =>
                    setAdjustments((p) => ({ ...p, ngPensionAmount: Number(e.target.value) || 0 }))
                  }
                  className="w-full h-9 px-2.5 text-xs tabular-nums bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg disabled:opacity-45 focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                />
              </div>

              <div className="p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={adjustments.ngNhfEnabled}
                      onChange={(e) => setAdjustments((p) => ({ ...p, ngNhfEnabled: e.target.checked }))}
                      className="accent-[#EAB308]"
                    />
                    NHF Relief (₦)
                  </label>
                  <button
                    type="button"
                    onClick={applyNgDefaultNhf}
                    className="text-[11px] text-[var(--accent-cobalt)] hover:underline cursor-pointer"
                  >
                    Set 2.5%
                  </button>
                </div>
                <input
                  type="number"
                  min="0"
                  step="10000"
                  disabled={!adjustments.ngNhfEnabled}
                  value={adjustments.ngNhfAmount}
                  onChange={(e) =>
                    setAdjustments((p) => ({ ...p, ngNhfAmount: Number(e.target.value) || 0 }))
                  }
                  className="w-full h-9 px-2.5 text-xs tabular-nums bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg disabled:opacity-45 focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                />
              </div>

              <div className="p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                  NHIS / Health (₦)
                </label>
                <input
                  type="number"
                  min="0"
                  step="10000"
                  value={adjustments.ngNhisAmount}
                  onChange={(e) =>
                    setAdjustments((p) => ({ ...p, ngNhisAmount: Number(e.target.value) || 0 }))
                  }
                  placeholder="Optional annual amount"
                  className="w-full h-9 px-2.5 text-xs tabular-nums bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                />
              </div>

              <div className="p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-medium text-[var(--text-primary)]">
                    Annual Rent Paid (₦)
                  </label>
                  <span className="text-[11px] font-medium text-[#10B981] tabular-nums">
                    Relief: {fmt(rentReliefPreview)}
                  </span>
                </div>
                <input
                  type="number"
                  min="0"
                  step="100000"
                  value={adjustments.ngAnnualRent}
                  onChange={(e) =>
                    setAdjustments((p) => ({ ...p, ngAnnualRent: Number(e.target.value) || 0 }))
                  }
                  placeholder="e.g. 2500000"
                  className="w-full h-9 px-2.5 text-xs tabular-nums bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                />
                <p className="text-[10px] text-[var(--text-secondary)] mt-1">
                  20% of rent, capped at ₦500,000
                </p>
              </div>
            </div>

            {/* Optional Small-Company CIT Eligibility Check */}
            <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={adjustments.ngCitEnabled}
                    onChange={(e) => setAdjustments((p) => ({ ...p, ngCitEnabled: e.target.checked }))}
                    className="accent-[#EAB308]"
                  />
                  <Building2 className="w-3.5 h-3.5 text-[#EAB308]" />
                  Optional Small-Company CIT Eligibility Check (₦100M turnover / ₦250M fixed assets)
                </label>
                {statutoryResult.citEligibility && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold ${
                      statutoryResult.citEligibility.isSmallCompanyExempt
                        ? 'text-[#10B981]'
                        : 'text-[#D97706] dark:text-[#FBBF24]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {statutoryResult.citEligibility.isSmallCompanyExempt
                      ? '0% Small-Company Exempt'
                      : 'Standard CIT Applies'}
                  </span>
                )}
              </div>

              {adjustments.ngCitEnabled && (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end">
                  <label className="block">
                    <span className="block text-[11px] text-[var(--text-secondary)] mb-1">Annual Turnover (₦)</span>
                    <input
                      type="number"
                      min="0"
                      step="1000000"
                      value={adjustments.ngCitTurnover}
                      onChange={(e) =>
                        setAdjustments((p) => ({ ...p, ngCitTurnover: Number(e.target.value) || 0 }))
                      }
                      className="w-full h-9 px-2.5 text-xs tabular-nums bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-[11px] text-[var(--text-secondary)] mb-1">Total Fixed Assets (₦)</span>
                    <input
                      type="number"
                      min="0"
                      step="1000000"
                      value={adjustments.ngCitFixedAssets}
                      onChange={(e) =>
                        setAdjustments((p) => ({ ...p, ngCitFixedAssets: Number(e.target.value) || 0 }))
                      }
                      className="w-full h-9 px-2.5 text-xs tabular-nums bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
                    />
                  </label>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    {statutoryResult.citEligibility?.summary}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* US: Filing Status + Optional State Tax */}
        {profile.code === 'US' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="block p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
              <span className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">Filing Status</span>
              <select
                value={adjustments.usFilingStatus}
                onChange={(e) =>
                  setAdjustments((p) => ({
                    ...p,
                    usFilingStatus: e.target.value as CalculatorAdjustments['usFilingStatus'],
                  }))
                }
                className="w-full h-9 px-2.5 text-xs bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
              >
                {profile.filingStatuses?.map((fs) => (
                  <option key={fs.id} value={fs.id}>
                    {fs.label} (Std. Ded: ${fs.standardDeduction.toLocaleString('en-US')})
                  </option>
                ))}
              </select>
            </label>
            <label className="block p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
              <span className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                Optional State Tax Rate (%)
              </span>
              <input
                type="number"
                min="0"
                max="15"
                step="0.25"
                value={adjustments.usStateRatePct}
                onChange={(e) =>
                  setAdjustments((p) => ({ ...p, usStateRatePct: Number(e.target.value) || 0 }))
                }
                placeholder="e.g. 5.0"
                className="w-full h-9 px-2.5 text-xs tabular-nums bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
              />
            </label>
            <div className="p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center text-[11px] text-[var(--text-secondary)]">
              Federal progressive brackets apply after standard deduction and sheet pre-tax deductions. State rates vary (0% in TX/FL/WA, higher in CA/NY).
            </div>
          </div>
        )}

        {/* CA: Federal + Province/Territory Selector */}
        {profile.code === 'CA' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="block p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
              <span className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">Province / Territory</span>
              <select
                value={adjustments.caProvinceCode}
                onChange={(e) => setAdjustments((p) => ({ ...p, caProvinceCode: e.target.value }))}
                className="w-full h-9 px-2.5 text-xs bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
              >
                {profile.provinces?.map((pr) => (
                  <option key={pr.code} value={pr.code}>
                    {pr.name} (~{(pr.estEffectiveRate * 100).toFixed(1)}% prov. est.)
                  </option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-1 lg:col-span-2 p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center text-[11px] text-[var(--text-secondary)]">
              Federal brackets (15%–33%) applied after the CA$16,129 Basic Personal Amount and RRSP/deductions from the table below, plus simplified provincial/territorial variance.
            </div>
          </div>
        )}

        {/* CN: Comprehensive Income + Social Insurance */}
        {profile.code === 'CN' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="block p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
              <span className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                Social Insurance &amp; Housing Fund (¥)
              </span>
              <input
                type="number"
                min="0"
                step="2000"
                value={adjustments.cnSocialInsurance}
                onChange={(e) =>
                  setAdjustments((p) => ({ ...p, cnSocialInsurance: Number(e.target.value) || 0 }))
                }
                className="w-full h-9 px-2.5 text-xs tabular-nums bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
              />
            </label>
            <label className="block p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
              <span className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                Special Additional Deductions (¥)
              </span>
              <input
                type="number"
                min="0"
                step="2000"
                value={adjustments.cnSpecialDeductions}
                onChange={(e) =>
                  setAdjustments((p) => ({ ...p, cnSpecialDeductions: Number(e.target.value) || 0 }))
                }
                className="w-full h-9 px-2.5 text-xs tabular-nums bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
              />
            </label>
            <div className="p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center text-[11px] text-[var(--text-secondary)]">
              Standard annual deduction of ¥60,000 is automatically applied before the 7 comprehensive IIT brackets (3%–45%).
            </div>
          </div>
        )}

        {/* UK: Region Selector + NI/Pension */}
        {profile.code === 'UK' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="block p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
              <span className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">UK Tax Region</span>
              <select
                value={adjustments.ukRegion}
                onChange={(e) =>
                  setAdjustments((p) => ({ ...p, ukRegion: e.target.value as 'ruk' | 'scotland' }))
                }
                className="w-full h-9 px-2.5 text-xs bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
              >
                <option value="ruk">England, Wales &amp; NI (20%–45%)</option>
                <option value="scotland">Scotland (19%–48% divergent bands)</option>
              </select>
            </label>
            <label className="block p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
              <span className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
                Workplace Pension Contribution (£)
              </span>
              <input
                type="number"
                min="0"
                step="500"
                value={adjustments.ukPensionAmount}
                onChange={(e) =>
                  setAdjustments((p) => ({ ...p, ukPensionAmount: Number(e.target.value) || 0 }))
                }
                className="w-full h-9 px-2.5 text-xs tabular-nums bg-[var(--bg-panel)] border border-[var(--border-hairline)] text-[var(--text-primary)] rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--accent-cobalt)]"
              />
            </label>
            <div className="p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex flex-col justify-center gap-1.5">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={adjustments.ukIncludeNi}
                  onChange={(e) => setAdjustments((p) => ({ ...p, ukIncludeNi: e.target.checked }))}
                  className="accent-[#EAB308]"
                />
                Include Employee National Insurance (8% / 2%)
              </label>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Personal Allowance £12,570 (tapers above £100k).
              </span>
            </div>
          </div>
        )}

        {/* Statutory Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] min-w-0">
            <p className="text-[11px] text-[var(--text-secondary)] truncate">Gross Income</p>
            <p className="font-display text-sm sm:text-base font-bold text-[var(--text-primary)] tabular-nums mt-0.5 truncate">
              {fmt(statutoryResult.grossIncome)}
            </p>
            {convertToNgn && !isPrimaryNg && (
              <p className="text-[10px] text-[var(--text-secondary)] tabular-nums mt-0.5 truncate">
                ≈ {fmtNgn(statutoryResult.grossIncome)}
              </p>
            )}
          </div>
          <div className="p-3 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] min-w-0">
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {profile.code === 'NG' ? 'Total Reliefs' : 'Allowance & Reliefs'}
            </p>
            <p className="font-display text-sm sm:text-base font-bold text-[#10B981] tabular-nums mt-0.5 truncate">
              {fmt(statutoryResult.statutoryReliefs + (profile.code === 'NG' ? 0 : statutoryResult.standardAllowance))}
            </p>
            {profile.code === 'NG' && (
              <p className="text-[10px] text-[var(--text-secondary)] tabular-nums mt-0.5 truncate">
                + ₦800k 0% band
              </p>
            )}
          </div>
          <div className="p-3 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)] min-w-0">
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              Est. Tax ({statutoryResult.effectiveRate.toFixed(1)}%)
            </p>
            <p className="font-display text-sm sm:text-base font-bold text-[#EF4444] tabular-nums mt-0.5 truncate">
              {fmt(statutoryResult.totalTax)}
            </p>
            {statutoryResult.secondaryTaxLabel && (
              <p className="text-[10px] text-[var(--text-secondary)] tabular-nums mt-0.5 truncate">
                Incl. {statutoryResult.secondaryTaxLabel}: {fmt(statutoryResult.secondaryTax)}
              </p>
            )}
            {convertToNgn && !isPrimaryNg && (
              <p className="text-[10px] text-[var(--text-secondary)] tabular-nums mt-0.5">
                ≈ {fmtNgn(statutoryResult.totalTax)}
              </p>
            )}
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--bg-panel-subtle)] border border-[var(--border-hairline)]">
            <p className="text-[11px] text-[var(--text-secondary)]">Estimated Net Income</p>
            <p className="font-display text-base sm:text-lg font-bold text-[#10B981] tabular-nums mt-0.5">
              {fmt(statutoryResult.netIncome)}
            </p>
            {convertToNgn && !isPrimaryNg && (
              <p className="text-[10px] text-[var(--text-secondary)] tabular-nums mt-0.5">
                ≈ {fmtNgn(statutoryResult.netIncome)}
              </p>
            )}
          </div>
        </div>

        {/* Progressive Bracket Breakdown Table */}
        {showBands && (
          <div className="rounded-xl border border-[var(--border-hairline)] overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-panel-subtle)] text-[var(--text-secondary)] border-b border-[var(--border-hairline)]">
                <tr>
                  <th className="py-2.5 px-4 text-left font-medium">{selectedTaxYear} Schedule Band</th>
                  <th className="py-2.5 px-4 text-right font-medium">Amount in Band</th>
                  <th className="py-2.5 px-4 text-right font-medium">Rate</th>
                  <th className="py-2.5 px-4 text-right font-medium">Tax in Band</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {statutoryResult.bandBreakdown.map((band) => (
                  <tr key={band.label}>
                    <td className="py-2 px-4 text-[var(--text-primary)]">{band.label}</td>
                    <td className="py-2 px-4 text-right tabular-nums text-[var(--text-primary)]">
                      {fmt(band.amountInBand)}
                    </td>
                    <td className="py-2 px-4 text-right tabular-nums text-[var(--text-secondary)]">
                      {(band.rate * 100).toFixed(1)}%
                    </td>
                    <td className="py-2 px-4 text-right tabular-nums font-medium text-[#EF4444]">
                      {fmt(band.tax)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 1. Compact Trend / Sparkline + Delta KPI Strip above the Grid */}
      <div className="px-5 py-4 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60">
        <SparklineKpiStrip
          items={buildTaxSparklines(statutoryResult, sheetTotals.taxPayable, profile, complianceScore)}
        />
      </div>

      {/* Editable Excel-Style Spreadsheet Grid */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-[var(--bg-panel-subtle)] border-b border-[var(--border-hairline)]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`py-3 px-4 text-xs font-semibold text-[var(--text-secondary)] border-r border-[var(--border-hairline)] last:border-r-0 whitespace-nowrap ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort(col.key)}
                    className={`inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] transition-colors cursor-pointer ${
                      col.align === 'right' ? 'flex-row-reverse' : ''
                    }`}
                  >
                    <span>{col.label}</span>
                    {renderSortIcon(col.key)}
                  </button>
                </th>
              ))}
              {convertToNgn && !isPrimaryNg && (
                <th className="py-3 px-4 text-right text-xs font-semibold text-[var(--text-secondary)] border-r border-[var(--border-hairline)] whitespace-nowrap">
                  Net (NGN)
                </th>
              )}
              <th className="py-3 px-3 w-10 text-center text-xs font-semibold text-[var(--text-secondary)]">
                <span className="sr-only">Delete</span>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--border-hairline)]">
            {sortedRows.map((row) => (
              <tr
                key={row.id}
                className="hover:bg-[var(--bg-panel-subtle)]/60 transition-colors"
              >
                <td className="p-0 border-r border-[var(--border-hairline)] min-w-[210px]">
                  <input
                    type="text"
                    value={row.label}
                    onChange={(e) => updateCell(row.id, 'label', e.target.value)}
                    aria-label="Stream name"
                    className="w-full h-11 px-4 text-sm font-medium bg-transparent text-[var(--text-primary)] focus:outline-none focus:bg-[var(--accent-cobalt)]/8"
                  />
                </td>

                <td className="p-0 border-r border-[var(--border-hairline)] min-w-[130px]">
                  <input
                    type="number"
                    min="0"
                    step={profile.code === 'NG' ? '50000' : '100'}
                    value={row.income}
                    onChange={(e) => updateCell(row.id, 'income', e.target.value)}
                    aria-label={`${row.label} income`}
                    className="w-full h-11 px-4 text-right text-sm tabular-nums bg-transparent text-[var(--text-primary)] focus:outline-none focus:bg-[var(--accent-cobalt)]/8"
                  />
                </td>

                <td className="py-3 px-4 text-right text-sm tabular-nums text-[var(--text-primary)] border-r border-[var(--border-hairline)] whitespace-nowrap bg-[var(--bg-panel-subtle)]/35">
                  {fmt(row.taxableAmount)}
                </td>

                <td className="p-0 border-r border-[var(--border-hairline)] min-w-[125px]">
                  <input
                    type="number"
                    min="0"
                    step={profile.code === 'NG' ? '25000' : '50'}
                    value={row.deduction}
                    onChange={(e) => updateCell(row.id, 'deduction', e.target.value)}
                    aria-label={`${row.label} deduction`}
                    className="w-full h-11 px-4 text-right text-sm tabular-nums bg-transparent text-[#10B981] font-medium focus:outline-none focus:bg-[var(--accent-cobalt)]/8"
                  />
                </td>

                <td className="p-0 border-r border-[var(--border-hairline)] min-w-[100px]">
                  <div className="flex items-center justify-end pr-3 h-11 focus-within:bg-[var(--accent-cobalt)]/8">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={row.taxRate}
                      onChange={(e) => updateCell(row.id, 'taxRate', e.target.value)}
                      aria-label={`${row.label} tax rate`}
                      className="w-16 text-right text-sm tabular-nums bg-transparent text-[var(--text-primary)] focus:outline-none"
                    />
                    <span className="text-xs text-[var(--text-secondary)] ml-1">%</span>
                  </div>
                </td>

                <td className="py-3 px-4 text-right text-sm tabular-nums font-medium text-[#EF4444] border-r border-[var(--border-hairline)] whitespace-nowrap bg-[var(--bg-panel-subtle)]/35">
                  {fmt(row.taxPayable)}
                </td>

                <td className="py-3 px-4 text-right text-sm tabular-nums font-semibold text-[#10B981] border-r border-[var(--border-hairline)] whitespace-nowrap bg-[var(--bg-panel-subtle)]/35">
                  {fmt(row.netBalance)}
                </td>

                {convertToNgn && !isPrimaryNg && (
                  <td className="py-3 px-4 text-right text-xs tabular-nums text-[var(--text-secondary)] border-r border-[var(--border-hairline)] whitespace-nowrap bg-[var(--bg-panel-subtle)]/35">
                    {fmtNgn(row.netBalance)}
                  </td>
                )}

                <td className="px-2 text-center">
                  <button
                    type="button"
                    onClick={() => deleteRow(row.id)}
                    aria-label={`Remove ${row.label}`}
                    className="p-1.5 text-[var(--text-secondary)] hover:text-[#EF4444] rounded-md transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>

          {/* Live Formula Totals Row */}
          <tfoot>
            <tr className="bg-[var(--bg-panel-subtle)] border-t-2 border-[var(--border-hairline)] font-semibold">
              <td className="py-3.5 px-4 text-xs uppercase tracking-wider text-[var(--text-primary)] border-r border-[var(--border-hairline)]">
                Totals ({sortedRows.length} rows)
              </td>
              <td className="py-3.5 px-4 text-right text-sm tabular-nums text-[var(--text-primary)] border-r border-[var(--border-hairline)] whitespace-nowrap">
                {fmt(sheetTotals.income)}
              </td>
              <td className="py-3.5 px-4 text-right text-sm tabular-nums text-[var(--text-primary)] border-r border-[var(--border-hairline)] whitespace-nowrap">
                {fmt(sheetTotals.taxableAmount)}
              </td>
              <td className="py-3.5 px-4 text-right text-sm tabular-nums text-[#10B981] border-r border-[var(--border-hairline)] whitespace-nowrap">
                {fmt(sheetTotals.deduction)}
              </td>
              <td className="py-3.5 px-4 text-right text-sm tabular-nums text-[var(--text-secondary)] border-r border-[var(--border-hairline)] whitespace-nowrap">
                {sheetTotals.effectiveRate.toFixed(1)}%
              </td>
              <td className="py-3.5 px-4 text-right text-sm tabular-nums text-[#EF4444] border-r border-[var(--border-hairline)] whitespace-nowrap">
                {fmt(sheetTotals.taxPayable)}
              </td>
              <td className="py-3.5 px-4 text-right text-sm tabular-nums text-[#10B981] border-r border-[var(--border-hairline)] whitespace-nowrap">
                {fmt(sheetTotals.netBalance)}
              </td>
              {convertToNgn && !isPrimaryNg && (
                <td className="py-3.5 px-4 text-right text-xs tabular-nums text-[var(--text-secondary)] border-r border-[var(--border-hairline)] whitespace-nowrap">
                  {fmtNgn(sheetTotals.netBalance)}
                </td>
              )}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Summary Footer */}
      <div className="px-5 py-3.5 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <span className="text-[var(--text-secondary)]">
          Rule file: <span className="font-medium text-[var(--text-primary)]">{profile.ruleVersion}</span> ·{' '}
          Exports include Jurisdiction, Currency, Tax Year, formulas &amp; non-advisory disclaimer.
        </span>
        <span className="font-medium text-[#10B981] tabular-nums">
          Est. stream deduction savings: {fmt(sheetTotals.taxSaved)}
        </span>
      </div>

      {/* Interactive 5-Chart Visual Analytics Panel */}
      <div className="p-5 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="eyebrow-label">Interactive Visualizations · {profile.code} ({profile.currency})</p>
            <h4 className="font-display text-base font-bold text-[var(--text-primary)] mt-0.5">
              Live Tax &amp; Cashflow Breakdown
            </h4>
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
            Updates automatically as you edit reliefs or income rows above
          </span>
        </div>

        {/* Row 1: Doughnut + Funnel / Tunnel */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <DoughnutAllocationChart
            title="Tax & Allocation Breakdown"
            subtitle={`Net Take-Home, ${profile.code === 'NG' ? 'PAYE Tax' : 'Tax'}, and Statutory Reliefs`}
            segments={buildAllocationDoughnut(statutoryResult, profile)}
            currency={profile.currency}
            centerLabel="Gross Base"
            centerValue={statutoryResult.grossIncome}
          />
          <FunnelWaterfallChart
            title="Income-to-Net Waterfall Tunnel"
            subtitle="Retention % across deductions, taxable base, tax & net cash"
            stages={buildFunnelStages(statutoryResult, profile)}
            currency={profile.currency}
          />
        </div>

        {/* Row 2: Flat 2D Column + Horizontal Ranked Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <ColumnComparisonChart
            title={columnMode === 'countries' ? 'Multi-Country Tax Comparison' : 'Quarterly Tax & Net Pacing'}
            subtitle={
              columnMode === 'countries'
                ? `Indicative equivalent across supported countries (${profile.currency})`
                : `Projected ${selectedTaxYear} quarterly tax liability & net cash (${profile.currency})`
            }
            data={
              columnMode === 'countries'
                ? buildMultiCountryColumns(statutoryResult.grossIncome, profile.currency, profile.code, profile.currency)
                : buildQuarterlyTaxColumns(statutoryResult.totalTax, statutoryResult.netIncome, profile.currency)
            }
            currency={profile.currency}
            primaryLabel="Estimated Tax"
            secondaryLabel="Net Take-Home"
            modeOptions={[
              { key: 'countries', label: 'All Countries' },
              { key: 'quarterly', label: 'Quarterly' },
            ]}
            activeMode={columnMode}
            onModeChange={(k) => setColumnMode(k as 'quarterly' | 'countries')}
          />
          <RankedBarChart
            title={barMode === 'reliefs' ? 'Tax Relief Caps & Deductions' : 'Top Income Streams'}
            subtitle={
              barMode === 'reliefs'
                ? `${profile.countryName} statutory allowances and deductions`
                : 'Ranked sheet inflows'
            }
            data={buildReliefAndStreamBars(profile, statutoryResult, rows, barMode)}
            currency={profile.currency}
            modeOptions={[
              { key: 'reliefs', label: 'Reliefs & Caps' },
              { key: 'streams', label: 'Streams' },
            ]}
            activeMode={barMode}
            onModeChange={(k) => setBarMode(k as 'reliefs' | 'streams')}
          />
        </div>

        {/* Row 3: Continuous 2D Line Chart with Crosshair Tooltip & Timeframe Pills */}
        <CashflowLineChart
          title="Cumulative Cashflow & Tax Accrued"
          subtitle={`Illustrative pacing in ${profile.currency} — hover to inspect exact period figures`}
          seriesByTimeframe={buildContinuousLineSeries(statutoryResult.netIncome, statutoryResult.totalTax, profile.currency)}
          currency={profile.currency}
          primaryLabel="Cumulative Net Cash"
          secondaryLabel="Cumulative Tax Accrued"
          strokeColor="#3478F6"
          secondaryColor="#10B981"
        />
      </div>
    </div>
  );
}

export default TaxAnalysisSheet;
