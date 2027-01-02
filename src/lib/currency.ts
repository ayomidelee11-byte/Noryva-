import type { CurrencyCode } from '@/src/types';

export interface CurrencyMeta {
  code: CurrencyCode;
  name: string;
  locale: string;
  symbolFallback: string;
  usdRate: number; // Illustrative reference FX rate: 1 USD = X currency
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  NGN: { code: 'NGN', name: 'Nigerian Naira', locale: 'en-NG', symbolFallback: '₦', usdRate: 1520 },
  GHS: { code: 'GHS', name: 'Ghanaian Cedi', locale: 'en-GH', symbolFallback: '₵', usdRate: 15.2 },
  USD: { code: 'USD', name: 'US Dollar', locale: 'en-US', symbolFallback: '$', usdRate: 1 },
  CAD: { code: 'CAD', name: 'Canadian Dollar', locale: 'en-CA', symbolFallback: 'CA$', usdRate: 1.37 },
  CNY: { code: 'CNY', name: 'Chinese Yuan', locale: 'zh-CN', symbolFallback: '¥', usdRate: 7.25 },
  GBP: { code: 'GBP', name: 'British Pound', locale: 'en-GB', symbolFallback: '£', usdRate: 0.79 },
  EUR: { code: 'EUR', name: 'Euro', locale: 'de-DE', symbolFallback: 'EUR ', usdRate: 0.92 },
  KES: { code: 'KES', name: 'Kenyan Shilling', locale: 'en-KE', symbolFallback: 'KSh ', usdRate: 129 },
  ZAR: { code: 'ZAR', name: 'South African Rand', locale: 'en-ZA', symbolFallback: 'R ', usdRate: 18.2 },
  AUD: { code: 'AUD', name: 'Australian Dollar', locale: 'en-AU', symbolFallback: 'A$', usdRate: 1.52 },
};

export const CURRENCY_LIST = Object.values(CURRENCIES).sort((a, b) => a.code.localeCompare(b.code));

export function formatCurrency(
  amount: number,
  currency?: CurrencyCode | '' | null,
  options?: { compact?: boolean; showDecimals?: boolean }
): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  if (!currency || !CURRENCIES[currency]) {
    const showDecimals = options?.showDecimals ?? true;
    return safeAmount.toLocaleString('en-US', {
      notation: options?.compact ? 'compact' : 'standard',
      minimumFractionDigits: options?.compact ? 0 : showDecimals ? 2 : 0,
      maximumFractionDigits: options?.compact ? 1 : showDecimals ? 2 : 0,
    });
  }
  const meta = CURRENCIES[currency];
  const showDecimals = options?.showDecimals ?? (currency === 'NGN' || currency === 'KES' ? false : true);
  try {
    let formatted = new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency: meta.code,
      currencyDisplay: 'narrowSymbol',
      notation: options?.compact ? 'compact' : 'standard',
      minimumFractionDigits: options?.compact ? 0 : showDecimals ? 2 : 0,
      maximumFractionDigits: options?.compact ? 1 : showDecimals ? 2 : 0,
    }).format(safeAmount);
    if (currency === 'NGN' && formatted.includes('NGN')) {
      formatted = formatted.replace(/NGN\s?/g, '₦');
    } else if (currency === 'GHS' && formatted.includes('GHS')) {
      formatted = formatted.replace(/GHS\s?/g, '₵');
    } else if (currency === 'CAD' && !formatted.includes('CA$') && formatted.includes('$')) {
      formatted = formatted.replace('$', 'CA$');
    }
    return formatted;
  } catch {
    return `${meta.symbolFallback}${safeAmount.toLocaleString('en-US', {
      minimumFractionDigits: showDecimals ? 2 : 0,
      maximumFractionDigits: showDecimals ? 2 : 0,
    })}`;
  }
}

export function convertCurrency(amount: number, from: CurrencyCode, to: CurrencyCode): number {
  if (!Number.isFinite(amount)) return 0;
  if (from === to) return amount;
  const fromMeta = CURRENCIES[from] || CURRENCIES.USD;
  const toMeta = CURRENCIES[to] || CURRENCIES.USD;
  const amountInUsd = amount / fromMeta.usdRate;
  return amountInUsd * toMeta.usdRate;
}

export function formatDateShort(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}
