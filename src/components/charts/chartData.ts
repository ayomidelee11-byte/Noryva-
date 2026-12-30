import { convertCurrency } from '@/src/lib/currency';
import {
  INDICATIVE_NGN_RATES,
  TAX_PROFILES,
  computeStatutoryTax,
  getDefaultAdjustments,
  type StatutoryCalcResult,
  type TaxProfile,
} from '@/src/lib/taxProfiles';
import type {
  ColumnDatum,
  DoughnutSegment,
  FunnelStage,
  LineDatum,
  LineTimeframe,
  RankedBarDatum,
  SparklineKpiItem,
} from '@/src/components/charts/TaxAnalyticsCharts';
import { formatCurrency } from '@/src/lib/currency';
import type { CurrencyCode } from '@/src/types';

/**
 * Compare effective statutory tax for the same real-value gross income
 * across NG, UK, CA, CN, and US converted back into displayCurrency.
 */
export function buildMultiCountryColumns(
  sourceGross: number,
  sourceCurrency: CurrencyCode,
  activeCode: string,
  displayCurrency: CurrencyCode
): ColumnDatum[] {
  const safeGross = Math.max(0, sourceGross);
  const ngnEquivalent =
    sourceCurrency === 'NGN'
      ? safeGross
      : safeGross * (INDICATIVE_NGN_RATES[sourceCurrency] ?? 1);

  return TAX_PROFILES.map((p) => {
    const rateToNgn = INDICATIVE_NGN_RATES[p.currency] ?? 1;
    const grossInLocal = rateToNgn > 0 ? ngnEquivalent / rateToNgn : safeGross;
    const res = computeStatutoryTax(p, grossInLocal, 0, getDefaultAdjustments(grossInLocal));
    const taxInDisplay =
      p.currency === displayCurrency
        ? res.totalTax
        : convertCurrency(res.totalTax, p.currency, displayCurrency);
    const netInDisplay =
      p.currency === displayCurrency
        ? res.netIncome
        : convertCurrency(res.netIncome, p.currency, displayCurrency);

    return {
      id: p.code,
      label: p.code === 'NG' ? 'NG ★' : p.code,
      sublabel: `${p.countryName} (${p.effectiveDate.slice(0, 4)} · ${res.effectiveRate.toFixed(1)}% eff.)`,
      primary: Math.round(taxInDisplay),
      secondary: Math.round(netInDisplay),
      highlight: p.code === activeCode,
    };
  });
}

export function buildQuarterlyTaxColumns(
  annualTax: number,
  annualNet: number,
  currency: CurrencyCode
): ColumnDatum[] {
  const weights = [0.22, 0.24, 0.26, 0.28];
  const labels = ['Q1', 'Q2', 'Q3', 'Q4'];
  return labels.map((lbl, i) => ({
    id: lbl,
    label: lbl,
    sublabel: `${lbl} Projected (${Math.round(weights[i] * 100)}% pacing)`,
    primary: currency === 'NGN' ? Math.round(annualTax * weights[i]) : Number((annualTax * weights[i]).toFixed(2)),
    secondary: currency === 'NGN' ? Math.round(annualNet * weights[i]) : Number((annualNet * weights[i]).toFixed(2)),
  }));
}

export function buildAllocationDoughnut(
  result: StatutoryCalcResult,
  profile: TaxProfile
): DoughnutSegment[] {
  const otherReliefs = Math.max(0, result.statutoryReliefs - result.rentReliefApplied);
  const netCash = Math.max(0, result.netIncome);
  const tax = Math.max(0, result.totalTax);

  return [
    {
      id: 'net',
      label: 'Net Take-Home',
      value: netCash,
      color: '#10B981',
    },
    {
      id: 'tax',
      label: profile.code === 'NG' ? 'PAYE Tax' : 'Income Tax & Levies',
      value: tax,
      color: '#3478F6',
    },
    {
      id: 'reliefs',
      label: profile.code === 'NG' ? 'Pension / NHF / NHIS' : 'Statutory Reliefs',
      value: otherReliefs,
      color: '#EAB308',
    },
    ...(profile.code === 'NG'
      ? [
          {
            id: 'rent',
            label: 'Rent Relief (20% cap)',
            value: result.rentReliefApplied,
            color: '#7C3AED',
          },
        ]
      : result.standardAllowance > 0
        ? [
            {
              id: 'allowance',
              label: 'Std. Allowance / Zero Band',
              value: Math.min(result.grossIncome, result.standardAllowance),
              color: '#7C3AED',
            },
          ]
        : []),
  ].filter((s) => s.value > 0);
}

export function buildFunnelStages(
  result: StatutoryCalcResult,
  profile: TaxProfile
): FunnelStage[] {
  const gross = Math.max(1, result.grossIncome);
  const afterReliefs = Math.max(0, result.grossIncome - result.statutoryReliefs);
  const taxableAfterZero =
    profile.code === 'NG'
      ? Math.max(0, result.taxableIncome - result.standardAllowance)
      : result.taxableIncome;
  const pct = (val: number) => Math.max(0, Math.min(100, (val / gross) * 100));

  return [
    {
      id: 'gross',
      label: 'Gross Annual Income',
      value: result.grossIncome,
      retentionPct: 100,
      subtext: 'Starting combined cash & taxable inflows before reliefs.',
      color: '#1D35D8',
    },
    {
      id: 'deductions',
      label: profile.code === 'NG' ? 'After Pension, NHF & Rent Relief' : 'After Statutory Deductions',
      value: afterReliefs,
      retentionPct: pct(afterReliefs),
      subtext: `${formatCurrency(result.statutoryReliefs, profile.currency)} deducted before progressive bands.`,
      color: '#214BE6',
    },
    {
      id: 'taxable',
      label: profile.code === 'NG' ? 'Chargeable Band (> ₦800k)' : 'Taxable Band Base',
      value: taxableAfterZero,
      retentionPct: pct(taxableAfterZero),
      subtext:
        profile.code === 'NG'
          ? 'Portion taxed progressively at 15%–25% after the ₦800,000 zero-rate band.'
          : 'Amount subject to progressive statutory brackets.',
      color: '#2563EB',
    },
    {
      id: 'tax',
      label: 'Estimated Total Tax',
      value: result.totalTax,
      retentionPct: pct(result.totalTax),
      subtext: `Effective tax rate: ${result.effectiveRate.toFixed(2)}% of gross income.`,
      color: '#2E6DF1',
    },
    {
      id: 'net',
      label: 'Net Take-Home Cash',
      value: result.netIncome,
      retentionPct: pct(result.netIncome),
      subtext: 'Estimated retained cash after statutory deductions & tax.',
      color: '#3478F6',
    },
  ];
}

export function buildContinuousLineSeries(
  annualNet: number,
  annualTax: number,
  currency: CurrencyCode
): Partial<Record<LineTimeframe, LineDatum[]>> {
  const round = (v: number) => (currency === 'NGN' ? Math.round(v) : Math.round(v * 100) / 100);
  const monthlyNet = annualNet / 12;
  const monthlyTax = annualTax / 12;

  const buildCurve = (labels: string[], scalePerStep: number, wave: number[]) => {
    let cumNet = 0;
    let cumTax = 0;
    return labels.map((label, i) => {
      const mult = wave[i % wave.length] ?? 1;
      cumNet += monthlyNet * scalePerStep * mult;
      cumTax += monthlyTax * scalePerStep * mult;
      return {
        label,
        primary: round(cumNet),
        secondary: round(cumTax),
      };
    });
  };

  return {
    '1M': buildCurve(['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'], 0.25, [0.92, 1.04, 0.98, 1.06]),
    '6M': buildCurve(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'], 1, [0.94, 0.98, 1.02, 0.96, 1.05, 1.05]),
    YTD: buildCurve(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], 1, [0.9, 0.95, 1.02, 0.96, 1.04, 1.08, 0.99, 1.01, 1.03, 0.98, 1.02, 1.02]),
    '1Y': buildCurve(['Q1', 'Q2', 'Q3', 'Q4'], 3, [0.95, 1.0, 1.01, 1.04]),
    ALL: buildCurve(['2023', '2024', '2025', '2026'], 12, [0.76, 0.88, 0.96, 1.0]),
  };
}

export function buildTaxSparklines(
  result: StatutoryCalcResult,
  sheetTaxPayable: number,
  profile: TaxProfile,
  completeness: number
): SparklineKpiItem[] {
  const deltaTax = sheetTaxPayable - result.totalTax;
  const effRate = result.effectiveRate;
  const monthlyCash = result.netIncome / 12;

  return [
    {
      id: 'eff-rate',
      label: 'Effective Tax Rate',
      value: `${effRate.toFixed(1)}%`,
      subtext: `${profile.code} · ${profile.ruleVersion}`,
      deltaLabel: effRate <= 18 ? 'Favorable' : effRate <= 28 ? 'Review' : 'Elevated',
      tone: effRate <= 18 ? 'favorable' : effRate <= 28 ? 'review' : 'adverse',
      points: [effRate * 0.88, effRate * 0.94, effRate * 1.05, effRate * 0.97, effRate * 1.01, effRate],
    },
    {
      id: 'monthly-cash',
      label: 'Monthly Cashflow Trend',
      value: formatCurrency(monthlyCash, profile.currency, { compact: Math.abs(monthlyCash) >= 1_000_000 }),
      subtext: `Avg. net / mo (${profile.currency})`,
      deltaLabel: '+4.2% est.',
      tone: monthlyCash >= 0 ? 'favorable' : 'adverse',
      points: [monthlyCash * 0.86, monthlyCash * 0.91, monthlyCash * 0.89, monthlyCash * 0.96, monthlyCash * 1.0, monthlyCash * 1.04],
    },
    {
      id: 'liability-delta',
      label: 'Model vs Statutory Delta',
      value: formatCurrency(Math.abs(deltaTax), profile.currency, { compact: Math.abs(deltaTax) >= 1_000_000 }),
      subtext: deltaTax >= 0 ? 'Sheet above statutory band' : 'Statutory above sheet rate',
      deltaLabel: deltaTax >= 0 ? 'Buffer' : 'Shortfall',
      tone: deltaTax >= 0 ? 'favorable' : 'adverse',
      points: [
        Math.abs(deltaTax) * 0.4 + 1,
        Math.abs(deltaTax) * 0.65 + 1,
        Math.abs(deltaTax) * 0.55 + 1,
        Math.abs(deltaTax) * 0.85 + 1,
        Math.abs(deltaTax) * 0.95 + 1,
        Math.abs(deltaTax) + 1,
      ],
    },
    {
      id: 'compliance-score',
      label: 'Compliance Readiness',
      value: `${completeness}%`,
      subtext: `${profile.authorityName}`,
      deltaLabel: completeness >= 85 ? 'On Track' : 'Review Needed',
      tone: completeness >= 85 ? 'favorable' : 'review',
      points: [Math.max(20, completeness - 28), Math.max(30, completeness - 21), Math.max(40, completeness - 14), Math.max(50, completeness - 9), Math.max(60, completeness - 3), completeness],
    },
  ];
}

export function buildReliefAndStreamBars(
  profile: TaxProfile,
  result: StatutoryCalcResult,
  rows: Array<{ id: string; label: string; income: number; deduction: number }>,
  mode: 'reliefs' | 'streams'
): RankedBarDatum[] {
  if (mode === 'streams') {
    return [...rows]
      .sort((a, b) => b.income - a.income)
      .slice(0, 6)
      .map((r, i) => ({
        id: r.id,
        label: r.label,
        value: r.income,
        meta: r.deduction > 0 ? `-${formatCurrency(r.deduction, profile.currency, { compact: true })} relief` : undefined,
        highlight: profile.code === 'NG' && i === 0,
      }));
  }

  // Relief caps / allowances view
  const items: RankedBarDatum[] = [];
  if (profile.code === 'NG') {
    items.push({
      id: 'ng-zero',
      label: 'NG 0% Tax-Free Band',
      value: profile.zeroRateThreshold ?? 800000,
      meta: 'NTA 2025 Anchor',
      highlight: true,
    });
    items.push({
      id: 'ng-rent-cap',
      label: 'Rent Relief Applied (cap ₦500k)',
      value: result.rentReliefApplied,
      meta: '20% of annual rent',
    });
    const pensionNhf = Math.max(0, result.statutoryReliefs - result.rentReliefApplied);
    items.push({
      id: 'ng-statutory',
      label: 'Pension / NHF / NHIS Reliefs',
      value: pensionNhf,
      meta: 'Statutory deductions',
    });
    items.push({
      id: 'ng-rent-headroom',
      label: 'Remaining Rent Cap Room',
      value: Math.max(0, (profile.rentReliefCap ?? 500000) - result.rentReliefApplied),
      meta: 'Max ₦500,000',
    });
  } else {
    items.push({
      id: 'std-allowance',
      label: `${profile.code} Standard Allowance`,
      value: result.standardAllowance,
      meta: `${profile.taxYear} baseline`,
    });
    items.push({
      id: 'stat-relief',
      label: 'Applied Deductions & Reliefs',
      value: result.statutoryReliefs,
    });
    if (result.secondaryTax > 0 && result.secondaryTaxLabel) {
      items.push({
        id: 'sec-tax',
        label: result.secondaryTaxLabel,
        value: result.secondaryTax,
      });
    }
    items.push({
      id: 'prim-tax',
      label: 'Primary Income Tax',
      value: result.primaryTax,
    });
  }

  return items.sort((a, b) => b.value - a.value);
}
