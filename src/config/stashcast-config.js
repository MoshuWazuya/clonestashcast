export const CURRENCY_SYMBOL = 'RM';

export function formatCurrency(value) {
  const num = Number(value) || 0;
  return `${CURRENCY_SYMBOL} ${num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const PERIOD_TYPE_META = {
  daily: {
    label: 'Daily',
    shortDescription:
      'Daily transaction records — used for full Random Forest seasonality forecasting and analytics.',
    badgeClass:
      'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  },
  monthly: {
    label: 'Monthly',
    shortDescription:
      'Monthly sales extracts — used for monthly trend forecasting and periodic analytics.',
    badgeClass:
      'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30',
  },
  yearly: {
    label: 'Yearly',
    shortDescription:
      'Annual sales summary — used for yearly totals and baseline daily-rate estimates.',
    badgeClass:
      'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30',
  },
};

export const UPLOAD_COPY = {
  pageTitleUpload: 'Upload Records',
  pageTitleRecords: 'Sales Records',
  pageSubtitle:
    'Upload daily, monthly, or yearly sales CSV files into your inventory system.',
  cardTitle: 'Upload Sales Records',
  cardDescription:
    'Auto-detects Daily (sale_date), Monthly (e.g. Jun 2020), or Yearly (NO., STOCK CODE, DESCRIPTION, SALES QTY, U\'PRICE, AMOUNT) CSV formats.',
  dropzoneTitle: 'Drag & drop CSV files here',
  dropzoneHint: 'Or click to browse (max 2 files)',
  supportedExamples: [
    'Daily: sale_date, product_name, quantity_sold',
    'Monthly: month, product_name, quantity_sold, amount',
    'Yearly: NO., STOCK CODE, DESCRIPTION, SALES QTY, U\'PRICE, AMOUNT',
  ],
  emptyRecordsTitle: 'No records yet',
  emptyRecordsDescription:
    'Get started by uploading your first daily, monthly, or yearly sales CSV file.',
};

export const CHAT_COPY = {
  title: 'StashCast AI',
  subtitle: 'Live Inventory & ML Companion',
  greetingTitle: "Hi! I'm your StashCast AI assistant",
  greetingSubtitle:
    'Ask me about low stock, 7-day / 28-day ML demand forecasts, restock costs in RM, or how to use StashCast.',
  inputPlaceholder: 'Ask about stock, forecasts, or restocks...',
  quickPrompts: [
    'What will run out in the next 7 days?',
    'Generate a restock list with estimated RM cost',
    'Which top 3 items have the highest predicted demand?',
    'Give me a 28-day forecast for Fragrant White Rice 5kg',
  ],
};
