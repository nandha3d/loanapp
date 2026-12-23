/**
 * Pure Indian formatting helpers (lakh/crore grouping, DD-MM-YYYY dates,
 * deposit period breakdown, and Indian Rupees in words).
 *
 * Always uses `en-IN` for Intl.NumberFormat because ICU builds for `kn-IN` and
 * `ml-IN` can fall back to Western 3-3 grouping (`500,000.00`).
 * Zero Prisma / Next.js imports so both server and client components can reuse it.
 */

export const INDIAN_NUMBER_LOCALE = 'en-IN';

export function createIndianInrFormatter(options?: {
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}): Intl.NumberFormat {
  return new Intl.NumberFormat(INDIAN_NUMBER_LOCALE, {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: options?.minimumFractionDigits ?? 2,
    maximumFractionDigits: options?.maximumFractionDigits ?? 2,
  });
}

export function createIndianNumberFormatter(options?: Intl.NumberFormatOptions): Intl.NumberFormat {
  return new Intl.NumberFormat(INDIAN_NUMBER_LOCALE, options);
}

/**
 * Group an integer digit string using the Indian numbering system:
 * last 3 digits, then groups of 2 digits (e.g. `12345678` -> `1,23,45,678`).
 */
function groupIndianDigits(digits: string): string {
  const clean = digits.replace(/^0+(?=\d)/, '');
  if (clean.length <= 3) return clean;
  const last3 = clean.slice(-3);
  const rest = clean.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

export function formatIndianInr(
  value: string | number | null | undefined,
  options?: {
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
    symbol?: string;
  },
): string {
  if (value == null || value === '') return '—';
  const minFrac = options?.minimumFractionDigits ?? 2;
  const maxFrac = options?.maximumFractionDigits ?? 2;
  const symbol = options?.symbol ?? '₹';

  // Fast, exact string path for large decimal strings (> 15 significant digits)
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const match = trimmed.match(/^(-)?(\d+)(?:\.(\d+))?$/);
    if (match && match[2].length >= 15) {
      const sign = match[1] ? '-' : '';
      const intPart = groupIndianDigits(match[2]);
      let fracPart = match[3] ?? '';
      if (fracPart.length > maxFrac) {
        fracPart = fracPart.slice(0, maxFrac);
      } else if (fracPart.length < minFrac) {
        fracPart = fracPart.padEnd(minFrac, '0');
      }
      return fracPart.length > 0 ? `${sign}${symbol}${intPart}.${fracPart}` : `${sign}${symbol}${intPart}`;
    }
  }

  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return String(value);

  if (symbol === '₹') {
    return new Intl.NumberFormat(INDIAN_NUMBER_LOCALE, {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: minFrac,
      maximumFractionDigits: maxFrac,
    }).format(num);
  }

  const formatted = Math.abs(num).toLocaleString(INDIAN_NUMBER_LOCALE, {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
  });
  return `${num < 0 ? '-' : ''}${symbol}${formatted}`;
}

export function formatIndianNumber(
  value: string | number | null | undefined,
  options?: Intl.NumberFormatOptions,
): string {
  if (value == null || value === '') return '—';
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return String(value);
  return new Intl.NumberFormat(INDIAN_NUMBER_LOCALE, options).format(num);
}

/**
 * Format an ISO calendar date (`YYYY-MM-DD` or ISO timestamp) as Indian `DD-MM-YYYY`.
 */
export function formatIndianDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export interface DepositPeriodBreakdown {
  years: number;
  months: number;
  days: number;
}

/**
 * Break a deposit tenure into Years / Months / Days for certificate display.
 */
export function computeDepositPeriodBreakdown(
  tenureMonths: number,
  openedOn?: string | null,
  maturityDate?: string | null,
): DepositPeriodBreakdown {
  if (openedOn && maturityDate) {
    const startMatch = openedOn.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const endMatch = maturityDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (startMatch && endMatch) {
      const sy = Number(startMatch[1]);
      const sm = Number(startMatch[2]);
      const sd = Number(startMatch[3]);
      const ey = Number(endMatch[1]);
      const em = Number(endMatch[2]);
      const ed = Number(endMatch[3]);

      let years = ey - sy;
      let months = em - sm;
      let days = ed - sd;

      if (days < 0) {
        months -= 1;
        const prevMonthDays = new Date(Date.UTC(ey, em - 1, 0)).getUTCDate();
        days += prevMonthDays;
      }
      if (months < 0) {
        years -= 1;
        months += 12;
      }
      if (years >= 0 && months >= 0 && days >= 0) {
        return { years, months, days };
      }
    }
  }

  const safeMonths = Math.max(0, Math.floor(tenureMonths || 0));
  return {
    years: Math.floor(safeMonths / 12),
    months: safeMonths % 12,
    days: 0,
  };
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return one ? `${TENS[ten]} ${ONES[one]}` : TENS[ten];
}

function threeDigitWords(n: number): string {
  const hundred = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (rem > 0) parts.push(twoDigitWords(rem));
  return parts.join(' ');
}

function integerToIndianWords(rawDigits: string): string {
  const digits = rawDigits.replace(/^0+/, '');
  if (!digits) return 'Zero';

  // Handle >= 10^7 via recursive Crore grouping (supports arbitrarily large amounts cleanly)
  if (digits.length > 7) {
    const croresDigits = digits.slice(0, -7);
    const restDigits = digits.slice(-7);
    const croreWords = integerToIndianWords(croresDigits);
    const restWords = restDigits.replace(/^0+/, '') ? integerToIndianWords(restDigits) : '';
    return restWords ? `${croreWords} Crore ${restWords}` : `${croreWords} Crore`;
  }

  const num = Number(digits);
  const parts: string[] = [];
  const lakhs = Math.floor(num / 100000);
  const thousands = Math.floor((num % 100000) / 1000);
  const remainder = num % 1000;

  if (lakhs > 0) parts.push(`${twoDigitWords(lakhs)} Lakh`);
  if (thousands > 0) parts.push(`${twoDigitWords(thousands)} Thousand`);
  if (remainder > 0) parts.push(threeDigitWords(remainder));

  return parts.join(' ');
}

/**
 * Convert an INR amount to standard Indian banking words.
 * Example: `500000.00` -> `Rupees Five Lakh Only`
 * Example: `1088.50` -> `Rupees One Thousand Eighty Eight and Paise Fifty Only`
 */
export function amountInIndianWords(value: string | number | null | undefined): string {
  if (value == null || value === '') return '';
  const str = typeof value === 'number'
    ? (Number.isFinite(value) ? value.toFixed(2) : '')
    : value.trim();
  if (!str) return '';

  const match = str.match(/^(-)?(\d+)(?:\.(\d+))?$/);
  if (!match) return '';

  const negative = Boolean(match[1]);
  const intDigits = match[2];
  const rawFrac = (match[3] ?? '').padEnd(2, '0');
  const paiseNum = Math.round(Number(`${rawFrac.slice(0, 2)}.${rawFrac.slice(2) || '0'}`));

  let carriedIntDigits = intDigits;
  let paise = paiseNum;
  if (paise >= 100) {
    paise = 0;
    // Carry 1 into integer string safely
    let carry = 1;
    const arr = intDigits.split('').map(Number);
    for (let i = arr.length - 1; i >= 0 && carry > 0; i--) {
      const sum = arr[i] + carry;
      arr[i] = sum % 10;
      carry = Math.floor(sum / 10);
    }
    if (carry > 0) arr.unshift(carry);
    carriedIntDigits = arr.join('');
  }

  const rupeeWords = integerToIndianWords(carriedIntDigits);
  const paiseWords = paise > 0 ? twoDigitWords(paise) : '';
  const prefix = negative ? 'Minus Rupees' : 'Rupees';
  return paiseWords
    ? `${prefix} ${rupeeWords} and Paise ${paiseWords} Only`
    : `${prefix} ${rupeeWords} Only`;
}
