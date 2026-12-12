import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createOpenAI } from '@ai-sdk/openai';
import { streamText, convertToModelMessages, tool, stepCountIs } from 'ai';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = process.env.PORT || 3001;
const ML_API_URL = (process.env.ML_API_URL || 'http://127.0.0.1:8000').replace(
  /\/+$/,
  '',
);

app.use(express.json({ limit: '10mb' }));

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;
const supabase =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

async function fetchFromML(endpointPath, timeoutMs = 20000) {
  try {
    const res = await fetch(`${ML_API_URL}${endpointPath}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { detail: text };
    }
    return {
      ok: res.ok,
      status: res.status,
      data,
      error: res.ok ? null : data?.detail || `ML service error (${res.status})`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 503,
      data: null,
      error: err?.message || 'ML service is unreachable',
    };
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/ml/health', async (_req, res) => {
  const mlRes = await fetchFromML('/health', 3000);
  if (mlRes.ok) {
    return res.json({ status: 'ok', mlUrl: ML_API_URL });
  }
  return res.status(503).json({ status: 'offline', error: mlRes.error });
});

app.get('/api/ml/forecast-all', async (req, res) => {
  const refresh = req.query.refresh === 'true';
  const mlRes = await fetchFromML(
    refresh ? '/forecast-all?refresh=true' : '/forecast-all',
    30000,
  );
  if (!mlRes.ok) {
    return res.status(mlRes.status || 503).json({ error: mlRes.error });
  }
  return res.json(mlRes.data);
});

app.get('/api/ml/forecast/:productName', async (req, res) => {
  const rawDays = parseInt(String(req.query.days ?? '7'), 10);
  const days = Number.isFinite(rawDays)
    ? Math.min(84, Math.max(1, rawDays))
    : 7;
  const endpoint = `/forecast/${encodeURIComponent(req.params.productName)}?days=${days}`;
  const mlRes = await fetchFromML(endpoint, 20000);
  if (!mlRes.ok) {
    return res.status(mlRes.status || 503).json({ error: mlRes.error });
  }
  return res.json(mlRes.data);
});

app.post('/api/chat', async (req, res) => {
  try {
    const apiKey = (
      process.env.OPENAI_API_KEY ||
      process.env.LLM_API_KEY ||
      ''
    ).trim();
    if (!apiKey) {
      return res.status(500).json({
        error:
          'Missing OPENAI_API_KEY (or LLM_API_KEY) in clone/.env. Add your API key and restart the server.',
      });
    }

    const isOpenRouterKey = apiKey.startsWith('sk-or-');
    const baseURL =
      (
        process.env.LLM_BASE_URL ||
        (isOpenRouterKey ? 'https://openrouter.ai/api/v1' : '')
      ).trim() || undefined;
    const defaultModel = isOpenRouterKey ? 'openai/gpt-4o-mini' : 'gpt-4o-mini';
    const modelName = (process.env.LLM_MODEL || defaultModel).trim();
    const llmProvider = createOpenAI({
      apiKey,
      ...(baseURL ? { baseURL } : {}),
    });
    const chatModel = baseURL
      ? llmProvider.chat(modelName)
      : llmProvider(modelName);

    const { messages } = req.body || {};
    if (!Array.isArray(messages)) {
      return res.status(400).json({ error: 'messages array is required' });
    }

    const [modelMessages, mlRes] = await Promise.all([
      convertToModelMessages(messages),
      fetchFromML('/forecast-all', 20000),
    ]);

    const hasLiveSummary = mlRes.ok && Array.isArray(mlRes.data?.summary);
    const mlContextBlock = hasLiveSummary
      ? `LIVE STORE INVENTORY & 7-DAY ML FORECAST (JSON):\n${JSON.stringify(mlRes.data.summary)}\n\nStrict Data Rules:\n1. Rely strictly on the provided JSON numbers or getProductForecast tool results—never invent products, stock counts, or quantities.\n2. Currency is Malaysian Ringgit (RM).\n3. Prioritize items with status CRITICAL or LOW_STOCK (focus on the top 10 most urgent if there are many).\n4. When recommending restocks, state the product name, current stock, predicted demand, suggested restock quantity, and est_restock_cost_rm.\n5. Mention when an item's forecast uses monthly_ml or yearly_baseline so the manager knows its confidence level.\n6. If the user asks about a specific product over 28 days, 12 weeks (84 days), or a daily/weekly breakdown, call the getProductForecast tool.\n7. Keep answers short, scannable, and formatted with Markdown bullet points and **bold** product names.`
      : `LIVE ML ENGINE STATUS: Currently offline (${mlRes.error || 'unreachable'}).\nIf the user asks for live stock numbers, restock lists, or ML demand forecasts, clearly tell them the Python ML engine (port 8000) is offline and suggest starting it with "pnpm dev" or "pnpm dev:ml". You can still help with general StashCast usage.`;

    const result = streamText({
      model: chatModel,
      messages: modelMessages,
      stopWhen: stepCountIs(3),
      tools: {
        getProductForecast: tool({
          description:
            'Get a single-product ML demand forecast (e.g., 7, 28, or 84 days / 12 weeks) from the StashCast ML engine.',
          inputSchema: z.object({
            productName: z
              .string()
              .describe('Exact product name from the store inventory'),
            days: z
              .number()
              .int()
              .min(1)
              .max(84)
              .default(28)
              .describe('Forecast horizon in days (7, 28, or 84)'),
          }),
          execute: async ({ productName, days }) => {
            const singleRes = await fetchFromML(
              `/forecast/${encodeURIComponent(productName)}?days=${days}`,
              20000,
            );
            if (!singleRes.ok) {
              return {
                error: singleRes.error || 'Could not fetch product forecast',
              };
            }
            return singleRes.data;
          },
        }),
      },
      system: `You are StashCast AI, a practical inventory advisor and platform assistant for an SME retail manager in Malaysia using StashCast.

You help users with:
- Live inventory status, restock priorities, and 3-tier ML demand forecasts (Daily ML, Monthly ML, Yearly Baseline)
- Understanding how to use StashCast (uploading Daily/Monthly/Yearly CSV records on Upload Records, viewing dashboards, managing products, kanban boards)
- Supply chain and inventory management best practices

${mlContextBlock}`,
    });

    await result.pipeUIMessageStreamToResponse(res, {
      onError: (err) => {
        console.error('[chat] stream error:', err);
        return err instanceof Error ? err.message : 'AI request failed.';
      },
    });
  } catch (error) {
    console.error('Error in chat API route:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: error.message });
    }
  }
});

const VALID_PERIOD_TYPES = new Set(['daily', 'monthly', 'yearly']);

function chunkArray(items, size) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function normalizeServerSaleDate(rawDate, periodType, fallbackYear) {
  const year = parseInt(fallbackYear, 10) || new Date().getFullYear();
  if (periodType === 'yearly') {
    return `${year}-12-31`;
  }
  const str = String(rawDate || '').trim();
  if (!str) return null;
  if (periodType === 'monthly') {
    const ym = str.match(/^(\d{4})-(\d{2})/);
    return ym ? `${ym[1]}-${ym[2]}-01` : null;
  }
  const ymd = str.match(/^(\d{4}-\d{2}-\d{2})/);
  return ymd ? ymd[1] : null;
}

app.post('/api/datasets/upload', async (req, res) => {
  try {
    const {
      periodType: rawPeriodType,
      year,
      fileName,
      skipDuplicateDates = true,
      data,
    } = req.body || {};

    const periodType = VALID_PERIOD_TYPES.has(rawPeriodType)
      ? rawPeriodType
      : 'yearly';

    console.log('[upload] Received upload request:', {
      periodType,
      year,
      fileName,
      rowCount: data?.length,
    });

    if (!Array.isArray(data) || data.length === 0) {
      return res
        .status(400)
        .json({ error: 'Missing required sales rows (data)' });
    }

    if (!supabase) {
      return res.status(500).json({ error: 'Supabase client is not configured' });
    }

    // Pre-load existing products once to avoid N+1 queries and preserve stock/cost
    const { data: existingProducts, error: loadProdErr } = await supabase
      .from('Product')
      .select('product_id, product_name, stock_code, product_price');

    if (loadProdErr) {
      console.error('[upload] Error loading products:', loadProdErr);
      return res.status(500).json({ error: loadProdErr.message });
    }

    const byStockCode = new Map();
    const byName = new Map();
    for (const p of existingProducts || []) {
      if (p.stock_code) {
        byStockCode.set(String(p.stock_code).trim().toLowerCase(), p);
      }
      if (p.product_name) {
        byName.set(String(p.product_name).trim().toLowerCase(), p);
      }
    }

    let productsUpserted = 0;
    const groupedByDate = new Map();
    const fallbackYear = parseInt(year, 10) || new Date().getFullYear();

    for (const row of data) {
      const stockCode = String(row.stock_code || '').trim();
      const productName = String(row.product_name || row.description || '').trim();
      const quantity = parseInt(row.quantity_sold ?? row.sales_qty, 10) || 0;
      const unitPrice = parseFloat(row.unit_price) || 0;
      const rawAmount = parseFloat(row.amount) || 0;

      if ((!productName && !stockCode) || quantity <= 0) continue;

      const saleDate = normalizeServerSaleDate(
        row.sale_date,
        periodType,
        fallbackYear,
      );
      if (!saleDate) continue;

      const codeKey = stockCode ? stockCode.toLowerCase() : null;
      const nameKey = productName ? productName.toLowerCase() : null;
      let matched =
        (codeKey && byStockCode.get(codeKey)) ||
        (nameKey && byName.get(nameKey)) ||
        null;

      if (matched) {
        const updates = {};
        if (!matched.stock_code && stockCode) {
          updates.stock_code = stockCode;
        }
        if (unitPrice > 0 && Number(matched.product_price) !== unitPrice) {
          updates.product_price = unitPrice;
        }
        if (Object.keys(updates).length > 0) {
          const { error: updateErr } = await supabase
            .from('Product')
            .update(updates)
            .eq('product_id', matched.product_id);
          if (!updateErr) {
            matched = { ...matched, ...updates };
            if (updates.stock_code) {
              byStockCode.set(updates.stock_code.toLowerCase(), matched);
            }
          }
        }
      } else {
        const { data: newProduct, error: productError } = await supabase
          .from('Product')
          .insert({
            stock_code: stockCode || null,
            product_name: productName || stockCode,
            product_price: unitPrice,
            cost_price: 0,
            current_stock: 0,
            reorder_level: 0,
            category_id: null,
          })
          .select('product_id, product_name, stock_code, product_price')
          .single();

        if (productError) {
          console.error('[upload] Error inserting product:', productError, {
            stockCode,
            productName,
          });
          continue;
        }
        matched = newProduct;
        if (matched.stock_code) {
          byStockCode.set(String(matched.stock_code).trim().toLowerCase(), matched);
        }
        if (matched.product_name) {
          byName.set(String(matched.product_name).trim().toLowerCase(), matched);
        }
        productsUpserted++;
      }

      const effectivePrice =
        unitPrice > 0 ? unitPrice : Number(matched.product_price || 0);
      const subtotal =
        rawAmount > 0
          ? Number(rawAmount.toFixed(2))
          : Number((quantity * effectivePrice).toFixed(2));

      if (!groupedByDate.has(saleDate)) {
        groupedByDate.set(saleDate, []);
      }
      groupedByDate.get(saleDate).push({
        product_id: matched.product_id,
        quantity_sold: quantity,
        subtotal,
      });
    }

    let candidateDates = [...groupedByDate.keys()].sort();
    if (candidateDates.length === 0) {
      return res
        .status(400)
        .json({ error: 'No valid dated sales rows could be processed.' });
    }

    // Duplicate date guard for daily and monthly imports
    let skippedDatesCount = 0;
    if (
      skipDuplicateDates &&
      (periodType === 'daily' || periodType === 'monthly')
    ) {
      const existingDatesSet = new Set();
      for (const dateChunk of chunkArray(candidateDates, 100)) {
        const { data: existingRows, error: dupErr } = await supabase
          .from('Sales')
          .select('sale_date')
          .eq('period_type', periodType)
          .in('sale_date', dateChunk);

        if (dupErr) {
          console.error('[upload] Error checking duplicate dates:', dupErr);
          return res.status(500).json({ error: dupErr.message });
        }
        for (const r of existingRows || []) {
          if (r.sale_date) existingDatesSet.add(r.sale_date);
        }
      }

      const filteredDates = candidateDates.filter(
        (d) => !existingDatesSet.has(d),
      );
      skippedDatesCount = candidateDates.length - filteredDates.length;
      candidateDates = filteredDates;

      if (candidateDates.length === 0) {
        return res.json({
          success: true,
          periodType,
          salesInserted: 0,
          salesPeriodsInserted: 0,
          skippedDatesCount,
          productsUpserted,
          message: 'All dates in this CSV already exist in the database.',
        });
      }
    }

    const uploadBatchId = randomUUID();
    const salesPayloads = candidateDates.map((saleDate) => {
      const items = groupedByDate.get(saleDate);
      const dayTotal = items.reduce((sum, item) => sum + item.subtotal, 0);
      return {
        sale_date: saleDate,
        salesman_id: null,
        total_amount: Number(dayTotal.toFixed(2)),
        period_type: periodType,
        upload_batch_id: uploadBatchId,
      };
    });

    const insertedSales = [];
    for (const salesChunk of chunkArray(salesPayloads, 100)) {
      let { data: chunkResult, error: salesError } = await supabase
        .from('Sales')
        .insert(salesChunk)
        .select('sales_id, sale_date');

      if (salesError && salesError.code === '23505') {
        const { data: maxRow } = await supabase
          .from('Sales')
          .select('sales_id')
          .order('sales_id', { ascending: false })
          .limit(1);

        const startSalesId = (maxRow?.[0]?.sales_id || 0) + 1;
        const explicitPayloads = salesChunk.map((p, idx) => ({
          sales_id: startSalesId + idx,
          ...p,
        }));
        const retry = await supabase
          .from('Sales')
          .insert(explicitPayloads)
          .select('sales_id, sale_date');
        chunkResult = retry.data;
        salesError = retry.error;
      }

      if (salesError) {
        console.error('[upload] Error creating Sales records:', salesError);
        return res
          .status(500)
          .json({ error: salesError.message || 'Failed to create sales records' });
      }
      insertedSales.push(...(chunkResult || []));
    }

    const salesIdByDate = new Map(
      insertedSales.map((s) => [s.sale_date, s.sales_id]),
    );

    const salesListPayloads = [];
    for (const saleDate of candidateDates) {
      const salesId = salesIdByDate.get(saleDate);
      if (!salesId) continue;
      for (const item of groupedByDate.get(saleDate)) {
        salesListPayloads.push({
          sales_id: salesId,
          product_id: item.product_id,
          quantity_sold: item.quantity_sold,
          subtotal: item.subtotal,
        });
      }
    }

    let salesInserted = 0;
    for (const listChunk of chunkArray(salesListPayloads, 500)) {
      const { error: listErr } = await supabase
        .from('Sales_List')
        .insert(listChunk);
      if (listErr) {
        console.error('[upload] Error inserting Sales_List batch:', listErr);
        return res
          .status(500)
          .json({ error: listErr.message || 'Failed to insert sales items' });
      }
      salesInserted += listChunk.length;
    }

    const periodStart = candidateDates[0];
    const periodEnd = candidateDates[candidateDates.length - 1];
    const logYear =
      parseInt(year, 10) || parseInt(periodEnd.slice(0, 4), 10) || fallbackYear;
    const totalAmount = Number(
      salesPayloads.reduce((sum, s) => sum + s.total_amount, 0).toFixed(2),
    );

    const { error: logErr } = await supabase.from('upload_log').insert({
      file_name: fileName || `${logYear} ${periodType} Sales Record`,
      year: logYear,
      item_count: salesInserted,
      total_amount: totalAmount,
      sales_id: insertedSales[0]?.sales_id ?? null,
      period_type: periodType,
      period_start: periodStart,
      period_end: periodEnd,
      upload_batch_id: uploadBatchId,
    });

    if (logErr) {
      console.error('[upload] Error inserting upload_log:', logErr);
    }

    clearSalesAnalyticsCache();

    return res.json({
      success: true,
      uploadBatchId,
      periodType,
      periodStart,
      periodEnd,
      salesPeriodsInserted: insertedSales.length,
      skippedDatesCount,
      productsUpserted,
      salesInserted,
    });
  } catch (error) {
    console.error('[upload] Upload error:', error);
    return res
      .status(500)
      .json({ error: error?.message || 'Internal server error' });
  }
});

app.delete('/api/datasets/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!supabase) {
      return res.status(500).json({ error: 'Supabase client is not configured' });
    }

    const { data: log, error: fetchErr } = await supabase
      .from('upload_log')
      .select('id, sales_id, upload_batch_id')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) {
      return res.status(500).json({ error: fetchErr.message });
    }
    if (!log) {
      return res.status(404).json({ error: 'Upload record not found' });
    }

    let salesIds = [];
    if (log.upload_batch_id) {
      const { data: batchSales, error: batchErr } = await supabase
        .from('Sales')
        .select('sales_id')
        .eq('upload_batch_id', log.upload_batch_id);
      if (batchErr) {
        return res.status(500).json({ error: batchErr.message });
      }
      salesIds = (batchSales || []).map((s) => s.sales_id);
    } else if (log.sales_id) {
      salesIds = [log.sales_id];
    }

    for (const idChunk of chunkArray(salesIds, 100)) {
      const { error: listDelErr } = await supabase
        .from('Sales_List')
        .delete()
        .in('sales_id', idChunk);
      if (listDelErr) {
        return res.status(500).json({ error: listDelErr.message });
      }

      const { error: salesDelErr } = await supabase
        .from('Sales')
        .delete()
        .in('sales_id', idChunk);
      if (salesDelErr) {
        return res.status(500).json({ error: salesDelErr.message });
      }
    }

    const { error: logDelErr } = await supabase
      .from('upload_log')
      .delete()
      .eq('id', id);

    if (logDelErr) {
      return res.status(500).json({ error: logDelErr.message });
    }

    clearSalesAnalyticsCache();

    return res.json({
      success: true,
      deletedSalesCount: salesIds.length,
    });
  } catch (error) {
    console.error('[upload] Delete error:', error);
    return res
      .status(500)
      .json({ error: error?.message || 'Internal server error' });
  }
});

// --- Sales Analytics Cache & Endpoints (Daily > Monthly > Yearly deduplication) ---
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SALES_CACHE_TTL_MS = 60_000;
let overviewCache = { data: null, expiresAt: 0 };
const productSalesCache = new Map();
const trendCache = new Map();

function clearSalesAnalyticsCache() {
  overviewCache = { data: null, expiresAt: 0 };
  productSalesCache.clear();
  trendCache.clear();
}

function parseMonthQueryParam(rawMonth) {
  if (rawMonth === undefined || rawMonth === null) return { isAll: true, monthNum: null, monthPad: null };
  const val = String(rawMonth).trim().toLowerCase();
  if (!val || val === 'all') return { isAll: true, monthNum: null, monthPad: null };
  if (!/^\d{1,2}$/.test(val)) return { error: 'Month must be between 1 and 12, or "all"' };
  const monthNum = parseInt(val, 10);
  if (monthNum < 1 || monthNum > 12) {
    return { error: 'Month must be between 1 and 12, or "all"' };
  }
  return { isAll: false, monthNum, monthPad: String(monthNum).padStart(2, '0') };
}

function computeMonthlyBreakdownForYear(yearRows) {
  const monthTotals = new Map();
  for (const r of yearRows) {
    if (r.period_type === 'yearly') continue;
    const mStr = String(r.sale_date || '').slice(5, 7);
    const mNum = parseInt(mStr, 10);
    if (!Number.isFinite(mNum) || mNum < 1 || mNum > 12) continue;
    monthTotals.set(mNum, (monthTotals.get(mNum) || 0) + (Number(r.total_amount) || 0));
  }
  const sortedMonths = [...monthTotals.keys()].sort((a, b) => a - b);
  return {
    availableMonths: sortedMonths,
    monthlyTotals: sortedMonths.map((m) => ({
      month: m,
      label: SHORT_MONTHS[m - 1],
      total: Number(monthTotals.get(m).toFixed(2)),
    })),
  };
}

async function fetchAllSalesRows() {
  const rows = [];
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('Sales')
      .select('sales_id, sale_date, total_amount, period_type')
      .order('sale_date', { ascending: true })
      .order('sales_id', { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) throw error;
    if (!data || data.length === 0) break;

    rows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}

function deduplicateSalesByPeriod(salesRows) {
  const byYear = new Map();

  for (const row of salesRows) {
    if (!row.sale_date) continue;
    const year = String(row.sale_date).slice(0, 4);
    if (!/^\d{4}$/.test(year)) continue;
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year).push({
      ...row,
      period_type: row.period_type || 'daily',
    });
  }

  const result = {};

  for (const [year, rows] of byYear.entries()) {
    const dailyOrMonthly = rows.filter(
      (r) => r.period_type === 'daily' || r.period_type === 'monthly',
    );
    const yearlyOnly = rows.filter((r) => r.period_type === 'yearly');

    let keptRows = [];
    if (dailyOrMonthly.length > 0) {
      const byMonth = new Map();
      for (const r of dailyOrMonthly) {
        const ym = String(r.sale_date).slice(0, 7);
        if (!byMonth.has(ym)) byMonth.set(ym, []);
        byMonth.get(ym).push(r);
      }

      for (const monthRows of byMonth.values()) {
        const dailyRows = monthRows.filter((r) => r.period_type === 'daily');
        if (dailyRows.length > 0) {
          keptRows.push(...dailyRows);
        } else {
          keptRows.push(...monthRows);
        }
      }
    } else {
      keptRows = yearlyOnly;
    }

    const total = Number(
      keptRows
        .reduce((sum, r) => sum + (Number(r.total_amount) || 0), 0)
        .toFixed(2),
    );
    const periodTypes = [...new Set(keptRows.map((r) => r.period_type))];

    result[year] = {
      rows: keptRows,
      total,
      periodTypes,
    };
  }

  return result;
}

async function fetchSalesListForIds(salesIds) {
  const chunks = chunkArray(salesIds, 20);
  const allItems = [];
  const pageSize = 1000;

  for (let i = 0; i < chunks.length; i += 5) {
    const batch = chunks.slice(i, i + 5);
    const batchResults = await Promise.all(
      batch.map(async (idChunk) => {
        const chunkItems = [];
        let offset = 0;
        while (true) {
          const { data, error } = await supabase
            .from('Sales_List')
            .select('product_id, quantity_sold, subtotal')
            .in('sales_id', idChunk)
            .range(offset, offset + pageSize - 1);

          if (error) throw error;
          if (!data || data.length === 0) break;

          chunkItems.push(...data);
          if (data.length < pageSize) break;
          offset += pageSize;
        }
        return chunkItems;
      }),
    );

    for (const resItems of batchResults) {
      allItems.push(...resItems);
    }
  }

  return allItems;
}

async function fetchAllProductsMap() {
  const productMap = new Map();
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from('Product')
      .select('product_id, product_name')
      .range(from, from + pageSize - 1);

    if (error) throw error;
    if (!data || data.length === 0) break;

    for (const p of data) {
      productMap.set(p.product_id, p.product_name);
    }
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return productMap;
}

app.get('/api/sales/overview', async (_req, res) => {
  try {
    if (!supabase) {
      return res.status(500).json({ error: 'Supabase client is not configured' });
    }

    const now = Date.now();
    if (overviewCache.data && overviewCache.expiresAt > now) {
      return res.json(overviewCache.data);
    }

    const salesRows = await fetchAllSalesRows();
    const byYear = deduplicateSalesByPeriod(salesRows);
    const sortedYearsAsc = Object.keys(byYear).sort((a, b) => Number(a) - Number(b));

    const yearlyTotals = sortedYearsAsc.map((year) => ({
      year,
      total: byYear[year].total,
      periodTypes: byYear[year].periodTypes,
    }));

    const availableYears = [...sortedYearsAsc].reverse().map((y) => Number(y));
    const totalSales = Number(
      yearlyTotals.reduce((sum, y) => sum + y.total, 0).toFixed(2),
    );

    const availableMonthsByYear = {};
    const monthlyTotalsByYear = {};
    for (const year of sortedYearsAsc) {
      const { availableMonths, monthlyTotals } = computeMonthlyBreakdownForYear(
        byYear[year].rows,
      );
      availableMonthsByYear[year] = availableMonths;
      monthlyTotalsByYear[year] = monthlyTotals;
    }

    const payload = {
      totalSales,
      availableYears,
      yearlyTotals,
      availableMonthsByYear,
      monthlyTotalsByYear,
    };

    overviewCache = {
      data: payload,
      expiresAt: now + SALES_CACHE_TTL_MS,
    };

    return res.json(payload);
  } catch (error) {
    console.error('[sales/overview] Error:', error);
    return res
      .status(500)
      .json({ error: error?.message || 'Failed to compute sales overview' });
  }
});

app.get('/api/sales/products', async (req, res) => {
  try {
    if (!supabase) {
      return res.status(500).json({ error: 'Supabase client is not configured' });
    }

    const rawYear = String(req.query.year || '').trim();
    if (!/^\d{4}$/.test(rawYear)) {
      return res.status(400).json({ error: 'Valid 4-digit year query parameter is required' });
    }

    const parsedMonth = parseMonthQueryParam(req.query.month);
    if (parsedMonth.error) {
      return res.status(400).json({ error: parsedMonth.error });
    }
    const { monthNum, monthPad } = parsedMonth;
    const cacheKey = `${rawYear}-${monthPad || 'all'}`;

    const now = Date.now();
    const cached = productSalesCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return res.json(cached.data);
    }

    const salesRows = await fetchAllSalesRows();
    const byYear = deduplicateSalesByPeriod(salesRows);
    const yearData = byYear[rawYear];

    const filteredRows = !yearData
      ? []
      : monthPad
        ? yearData.rows.filter((r) => String(r.sale_date).startsWith(`${rawYear}-${monthPad}`))
        : yearData.rows;

    if (filteredRows.length === 0) {
      const emptyPayload = { year: Number(rawYear), month: monthNum, products: [] };
      productSalesCache.set(cacheKey, {
        data: emptyPayload,
        expiresAt: now + SALES_CACHE_TTL_MS,
      });
      return res.json(emptyPayload);
    }

    const salesIds = filteredRows.map((r) => r.sales_id);
    const [salesListItems, productMap] = await Promise.all([
      fetchSalesListForIds(salesIds),
      fetchAllProductsMap(),
    ]);

    const aggByProduct = new Map();
    for (const item of salesListItems) {
      const pid = item.product_id;
      if (!pid) continue;
      if (!aggByProduct.has(pid)) {
        aggByProduct.set(pid, { sales: 0, quantity: 0 });
      }
      const entry = aggByProduct.get(pid);
      entry.sales += Number(item.subtotal) || 0;
      entry.quantity += Number(item.quantity_sold) || 0;
    }

    const products = [...aggByProduct.entries()]
      .sort((a, b) => b[1].sales - a[1].sales)
      .slice(0, 15)
      .map(([productId, agg]) => {
        const fullName = productMap.get(productId) || 'Unknown';
        return {
          product_id: productId,
          fullName,
          product: fullName.length > 20 ? `${fullName.slice(0, 20)}…` : fullName,
          sales: Number(agg.sales.toFixed(2)),
          quantity: agg.quantity,
        };
      });

    const payload = { year: Number(rawYear), month: monthNum, products };
    productSalesCache.set(cacheKey, {
      data: payload,
      expiresAt: now + SALES_CACHE_TTL_MS,
    });

    return res.json(payload);
  } catch (error) {
    console.error('[sales/products] Error:', error);
    return res
      .status(500)
      .json({ error: error?.message || 'Failed to compute product sales' });
  }
});

app.get('/api/sales/trend', async (req, res) => {
  try {
    if (!supabase) {
      return res.status(500).json({ error: 'Supabase client is not configured' });
    }

    const rawYear = String(req.query.year || '').trim();
    if (!/^\d{4}$/.test(rawYear)) {
      return res.status(400).json({ error: 'Valid 4-digit year query parameter is required' });
    }

    const parsedMonth = parseMonthQueryParam(req.query.month);
    if (parsedMonth.error || parsedMonth.isAll) {
      return res.status(400).json({ error: 'Month query parameter between 1 and 12 is required' });
    }
    const { monthNum, monthPad } = parsedMonth;
    const cacheKey = `${rawYear}-${monthPad}`;

    const now = Date.now();
    const cached = trendCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return res.json(cached.data);
    }

    const salesRows = await fetchAllSalesRows();
    const byYear = deduplicateSalesByPeriod(salesRows);
    const yearData = byYear[rawYear];

    if (!yearData || yearData.rows.length === 0) {
      const emptyPayload = {
        year: Number(rawYear),
        month: monthNum,
        mode: 'empty',
        periodTotal: 0,
        points: [],
      };
      trendCache.set(cacheKey, {
        data: emptyPayload,
        expiresAt: now + SALES_CACHE_TTL_MS,
      });
      return res.json(emptyPayload);
    }

    const monthPrefix = `${rawYear}-${monthPad}`;
    const monthRows = yearData.rows.filter((r) =>
      String(r.sale_date).startsWith(monthPrefix),
    );

    if (monthRows.length === 0) {
      const emptyPayload = {
        year: Number(rawYear),
        month: monthNum,
        mode: 'empty',
        periodTotal: 0,
        points: [],
      };
      trendCache.set(cacheKey, {
        data: emptyPayload,
        expiresAt: now + SALES_CACHE_TTL_MS,
      });
      return res.json(emptyPayload);
    }

    const periodTotal = Number(
      monthRows
        .reduce((sum, r) => sum + (Number(r.total_amount) || 0), 0)
        .toFixed(2),
    );

    const dailyRows = monthRows.filter((r) => r.period_type === 'daily');
    let payload;

    if (dailyRows.length > 1) {
      const byDate = new Map();
      for (const r of dailyRows) {
        const d = String(r.sale_date).slice(0, 10);
        byDate.set(d, (byDate.get(d) || 0) + (Number(r.total_amount) || 0));
      }

      const points = [...byDate.keys()]
        .sort()
        .map((dateStr) => {
          const dayNum = dateStr.slice(8, 10);
          return {
            label: `${dayNum} ${SHORT_MONTHS[monthNum - 1]}`,
            date: dateStr,
            total: Number(byDate.get(dateStr).toFixed(2)),
            isSelected: false,
          };
        });

      payload = {
        year: Number(rawYear),
        month: monthNum,
        mode: 'daily',
        periodTotal,
        points,
      };
    } else {
      const { monthlyTotals } = computeMonthlyBreakdownForYear(yearData.rows);
      const points = monthlyTotals.map((m) => ({
        label: m.label,
        month: m.month,
        total: m.total,
        isSelected: m.month === monthNum,
      }));

      payload = {
        year: Number(rawYear),
        month: monthNum,
        mode: 'monthly',
        periodTotal,
        points,
      };
    }

    trendCache.set(cacheKey, {
      data: payload,
      expiresAt: now + SALES_CACHE_TTL_MS,
    });

    return res.json(payload);
  } catch (error) {
    console.error('[sales/trend] Error:', error);
    return res
      .status(500)
      .json({ error: error?.message || 'Failed to compute sales trend' });
  }
});

if (process.env.NODE_ENV === 'production') {
  const distDir = path.join(__dirname, 'dist');
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) {
      return next();
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(port, () => {
  console.log(`Express API server listening on http://localhost:${port}`);
});
