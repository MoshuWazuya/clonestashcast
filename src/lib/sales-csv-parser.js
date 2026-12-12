const MONTH_NAMES = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function pad2(n) {
  return String(n).padStart(2, '0');
}

function isValidCalendarDate(year, month, day) {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(year, month - 1, day);
  return (
    dt.getFullYear() === year &&
    dt.getMonth() === month - 1 &&
    dt.getDate() === day
  );
}

function cleanNumberString(raw) {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/RM/gi, '')
    .replace(/[$,\s]/g, '')
    .trim();
}

function parseQuantity(raw) {
  const cleaned = cleanNumberString(raw);
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return NaN;
  return Math.round(num);
}

function parseDecimal(raw) {
  const cleaned = cleanNumberString(raw);
  if (!cleaned) return 0;
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function normalizeHeaderName(header) {
  return String(header || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function findHeaderIndex(normalizedHeaders, aliases) {
  for (const alias of aliases) {
    const idx = normalizedHeaders.indexOf(alias);
    if (idx !== -1) return idx;
  }
  return -1;
}

/**
 * Parses a single CSV line while preserving commas inside quotes and unescaping "".
 */
export function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());

  return result.map((val) => val.replace(/^["']|["']$/g, '').trim());
}

/**
 * Parses YYYY-MM-DD, YYYY/MM/DD, DD/MM/YYYY, or DD-MM-YYYY into YYYY-MM-DD.
 */
export function normalizeDailyDate(raw) {
  const val = String(raw || '').trim();
  if (!val) return null;

  let year;
  let month;
  let day;

  const isoMatch = val.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  const dmyMatch = val.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s.*)?$/);

  if (isoMatch) {
    year = parseInt(isoMatch[1], 10);
    month = parseInt(isoMatch[2], 10);
    day = parseInt(isoMatch[3], 10);
  } else if (dmyMatch) {
    day = parseInt(dmyMatch[1], 10);
    month = parseInt(dmyMatch[2], 10);
    year = parseInt(dmyMatch[3], 10);
  } else {
    return null;
  }

  if (!isValidCalendarDate(year, month, day)) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Parses YYYY-MM, YYYY/MM, MM/YYYY, MM-YYYY, Jun 2020, June 2020, Jun-2020, 2020-Jun into YYYY-MM-01.
 */
export function normalizeMonthDate(raw) {
  const val = String(raw || '').trim();
  if (!val) return null;

  let year;
  let month;

  const ymMatch = val.match(/^(\d{4})[-/\s](\d{1,2})$/);
  const myMatch = val.match(/^(\d{1,2})[-/\s](\d{4})$/);
  const monthNameYearMatch = val.match(/^([A-Za-z]+)[-\s,]+(\d{4})$/);
  const yearMonthNameMatch = val.match(/^(\d{4})[-\s]+([A-Za-z]+)$/);

  if (ymMatch) {
    year = parseInt(ymMatch[1], 10);
    month = parseInt(ymMatch[2], 10);
  } else if (myMatch) {
    month = parseInt(myMatch[1], 10);
    year = parseInt(myMatch[2], 10);
  } else if (monthNameYearMatch) {
    month = MONTH_NAMES[monthNameYearMatch[1].toLowerCase()];
    year = parseInt(monthNameYearMatch[2], 10);
  } else if (yearMonthNameMatch) {
    year = parseInt(yearMonthNameMatch[1], 10);
    month = MONTH_NAMES[yearMonthNameMatch[2].toLowerCase()];
  } else {
    return null;
  }

  if (!year || !month || month < 1 || month > 12 || year < 1990 || year > 2100) {
    return null;
  }

  return `${year}-${pad2(month)}-01`;
}

/**
 * Extracts year and optional month from filenames like "Jun 2020.csv", "2020-06.csv", or "2025 Cleaned.csv".
 */
export function detectPeriodFromFilename(fileName) {
  const name = String(fileName || '');
  if (!name) return { year: null, month: null };

  const ymMatch = name.match(/(19\d{2}|20\d{2})[-_./](\d{1,2})(?!\d)/);
  if (ymMatch) {
    const m = parseInt(ymMatch[2], 10);
    if (m >= 1 && m <= 12) {
      return { year: parseInt(ymMatch[1], 10), month: m };
    }
  }

  const monthWordYearMatch = name.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[-\s_]*(19\d{2}|20\d{2})\b/i,
  );
  if (monthWordYearMatch) {
    const month = MONTH_NAMES[monthWordYearMatch[1].toLowerCase()] || null;
    const year = parseInt(monthWordYearMatch[2], 10);
    return { year, month };
  }

  const yearMonthWordMatch = name.match(
    /\b(19\d{2}|20\d{2})[-\s_]*(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i,
  );
  if (yearMonthWordMatch) {
    const year = parseInt(yearMonthWordMatch[1], 10);
    const month = MONTH_NAMES[yearMonthWordMatch[2].toLowerCase()] || null;
    return { year, month };
  }

  const yearMatch = name.match(/\b(19\d{2}|20\d{2})\b/);
  return {
    year: yearMatch ? parseInt(yearMatch[1], 10) : null,
    month: null,
  };
}

/**
 * Parses daily, monthly, or yearly sales CSV text and auto-detects its periodType.
 */
export function parseSalesCSV(csvText, options = {}) {
  const {
    fallbackYear,
    fallbackMonth,
    forcePeriodType,
    fileName = '',
  } = options;

  const cleanedText = String(csvText || '').replace(/^\uFEFF/, '');
  const lines = cleanedText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) {
    throw new Error('CSV must contain at least a header row and one data row.');
  }

  const rawHeaders = parseCSVLine(lines[0]);
  const normalizedHeaders = rawHeaders.map(normalizeHeaderName);

  const dateColIdx = findHeaderIndex(normalizedHeaders, [
    'sale_date',
    'date',
    'transaction_date',
    'order_date',
    'sale_month',
    'month',
    'period',
    'month_year',
    'year_month',
  ]);
  let stockCodeIdx = findHeaderIndex(normalizedHeaders, [
    'stock_code',
    'sku',
    'item_code',
    'code',
  ]);
  let productNameIdx = findHeaderIndex(normalizedHeaders, [
    'product_name',
    'description',
    'product',
    'item',
    'item_name',
  ]);
  let qtyIdx = findHeaderIndex(normalizedHeaders, [
    'quantity_sold',
    'sales_qty',
    'quantity',
    'qty',
  ]);
  let unitPriceIdx = findHeaderIndex(normalizedHeaders, [
    'unit_price',
    'u_price',
    'price',
  ]);
  let amountIdx = findHeaderIndex(normalizedHeaders, [
    'amount',
    'subtotal',
    'total',
    'sales_amount',
  ]);

  // Legacy positional fallback for 6-column format: NO., STOCK CODE, DESCRIPTION, SALES QTY, U'PRICE, AMOUNT
  if ((productNameIdx === -1 || qtyIdx === -1) && rawHeaders.length >= 6) {
    if (stockCodeIdx === -1) stockCodeIdx = 1;
    if (productNameIdx === -1) productNameIdx = 2;
    if (qtyIdx === -1) qtyIdx = 3;
    if (unitPriceIdx === -1) unitPriceIdx = 4;
    if (amountIdx === -1) amountIdx = 5;
  }

  if (productNameIdx === -1 && stockCodeIdx === -1) {
    throw new Error(
      'CSV is missing a product name or stock code column (e.g. product_name, DESCRIPTION, or STOCK CODE).',
    );
  }
  if (qtyIdx === -1) {
    throw new Error(
      'CSV is missing a quantity column (e.g. quantity_sold, SALES QTY, or qty).',
    );
  }

  const filePeriod = detectPeriodFromFilename(fileName);
  const resolvedYear =
    parseInt(fallbackYear, 10) || filePeriod.year || new Date().getFullYear();
  const parsedFallbackMonth = fallbackMonth ? parseInt(fallbackMonth, 10) : null;
  const resolvedMonth =
    parsedFallbackMonth && parsedFallbackMonth >= 1 && parsedFallbackMonth <= 12
      ? parsedFallbackMonth
      : filePeriod.month;

  // Inspect date values in the CSV to detect daily vs monthly when a date column is present
  let dailyHits = 0;
  let monthlyHits = 0;
  const dataLines = lines.slice(1);

  if (dateColIdx !== -1) {
    for (let i = 0; i < Math.min(dataLines.length, 50); i++) {
      const cols = parseCSVLine(dataLines[i]);
      const rawDate = cols[dateColIdx] || '';
      if (!rawDate) continue;
      if (normalizeDailyDate(rawDate)) {
        dailyHits++;
      } else if (normalizeMonthDate(rawDate)) {
        monthlyHits++;
      }
    }
  }

  let periodType;
  if (forcePeriodType && ['daily', 'monthly', 'yearly'].includes(forcePeriodType)) {
    periodType = forcePeriodType;
  } else if (dateColIdx !== -1) {
    if (dailyHits === 0 && monthlyHits === 0) {
      throw new Error(
        'Date/period column found, but values could not be parsed as daily (YYYY-MM-DD / DD/MM/YYYY) or monthly (Jun 2020 / YYYY-MM) dates.',
      );
    }
    periodType = dailyHits >= monthlyHits ? 'daily' : 'monthly';
  } else if (resolvedMonth) {
    periodType = 'monthly';
  } else {
    periodType = 'yearly';
  }

  const rows = [];
  let skippedRowsCount = 0;

  for (const line of dataLines) {
    const cols = parseCSVLine(line);
    const stockCode = stockCodeIdx !== -1 ? (cols[stockCodeIdx] || '').trim() : '';
    const productName = productNameIdx !== -1 ? (cols[productNameIdx] || '').trim() : '';
    const qty = parseQuantity(cols[qtyIdx]);
    const unitPrice = unitPriceIdx !== -1 ? parseDecimal(cols[unitPriceIdx]) : 0;
    const rawAmount = amountIdx !== -1 ? parseDecimal(cols[amountIdx]) : 0;

    if ((!productName && !stockCode) || !Number.isFinite(qty) || qty <= 0) {
      skippedRowsCount++;
      continue;
    }

    let saleDate = null;
    if (dateColIdx !== -1) {
      const rawDate = cols[dateColIdx] || '';
      if (periodType === 'daily') {
        saleDate = normalizeDailyDate(rawDate);
      } else if (periodType === 'monthly') {
        saleDate =
          normalizeMonthDate(rawDate) ||
          (normalizeDailyDate(rawDate)
            ? `${normalizeDailyDate(rawDate).slice(0, 7)}-01`
            : null);
      } else {
        const d = normalizeDailyDate(rawDate) || normalizeMonthDate(rawDate);
        const y = d ? d.slice(0, 4) : String(resolvedYear);
        saleDate = `${y}-12-31`;
      }

      if (!saleDate) {
        skippedRowsCount++;
        continue;
      }
    } else if (periodType === 'monthly') {
      const m = resolvedMonth || 1;
      saleDate = `${resolvedYear}-${pad2(m)}-01`;
    } else if (periodType === 'yearly') {
      saleDate = `${resolvedYear}-12-31`;
    } else {
      // Forced 'daily' without a date column is invalid
      skippedRowsCount++;
      continue;
    }

    const amount =
      rawAmount > 0
        ? Number(rawAmount.toFixed(2))
        : unitPrice > 0
          ? Number((qty * unitPrice).toFixed(2))
          : 0;

    rows.push({
      sale_date: saleDate,
      stock_code: stockCode || null,
      product_name: productName || stockCode,
      quantity_sold: qty,
      unit_price: Number(unitPrice.toFixed(2)),
      amount,
    });
  }

  const uniqueDates = [...new Set(rows.map((r) => r.sale_date))].sort();
  const periodStart = uniqueDates[0] || null;
  const periodEnd = uniqueDates[uniqueDates.length - 1] || null;

  return {
    headers: rawHeaders,
    totalColumns: rawHeaders.length,
    periodType,
    periodStart,
    periodEnd,
    uniquePeriodsCount: uniqueDates.length,
    rows,
    skippedRowsCount,
  };
}
