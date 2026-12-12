import calendar
import json
import os
import threading
import time
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional, cast

import pandas as pd
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from openai import OpenAI
from pydantic import BaseModel
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error
from supabase import Client, create_client

_BASE_DIR = Path(__file__).resolve().parent
load_dotenv(_BASE_DIR.parent / ".env", override=True)
load_dotenv(_BASE_DIR / ".env", override=True)

app = FastAPI(title="StashCast ML Engine")

# Allow the React frontend to communicate with this server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Thread-safe lazy Supabase client & auto-reconnect
db_lock = threading.Lock()
supabase: Optional[Client] = None
_supabase_creds: tuple[Optional[str], Optional[str]] = (None, None)

# 3-minute in-memory TTL cache for storewide forecast summaries
SUMMARY_CACHE_TTL_SECONDS = 180
_summary_cache: dict[int, tuple[float, list[dict]]] = {}
_cache_lock = threading.Lock()


def _get_supabase_creds() -> tuple[str, str]:
    url = (
        os.environ.get("SUPABASE_URL")
        or os.environ.get("VITE_SUPABASE_URL")
        or ""
    ).strip()
    key = (
        os.environ.get("SUPABASE_KEY")
        or os.environ.get("VITE_SUPABASE_ANON_KEY")
        or ""
    ).strip()
    return url, key


def _create_supabase_client() -> Client:
    url, key = _get_supabase_creds()
    if not url or not key:
        raise HTTPException(
            status_code=500,
            detail="SUPABASE_URL/VITE_SUPABASE_URL and SUPABASE_KEY/VITE_SUPABASE_ANON_KEY must be set in .env",
        )
    return create_client(url, key)


def get_supabase_client() -> Client:
    global supabase, _supabase_creds
    creds = _get_supabase_creds()
    if supabase is None or _supabase_creds != creds:
        supabase = _create_supabase_client()
        _supabase_creds = creds
    return supabase


def execute_db(query_fn):
    """Runs Supabase queries one at a time and resets the client if Windows drops the HTTP/2 socket."""
    global supabase, _supabase_creds
    with db_lock:
        client = get_supabase_client()
        try:
            return query_fn(client)
        except HTTPException:
            raise
        except Exception as e:
            print(f"--- DB CONNECTION RESET & RETRY: {e} ---")
            supabase = _create_supabase_client()
            _supabase_creds = _get_supabase_creds()
            return query_fn(supabase)


def get_llm_client() -> Optional[OpenAI]:
    api_key = (
        os.environ.get("LLM_API_KEY")
        or os.environ.get("OPENAI_API_KEY")
        or ""
    ).strip()
    if not api_key:
        return None
    is_openrouter = api_key.startswith("sk-or-")
    base_url = (
        os.environ.get("LLM_BASE_URL")
        or ("https://openrouter.ai/api/v1" if is_openrouter else "")
    ).strip() or None
    return OpenAI(api_key=api_key, base_url=base_url)


class AIQuestion(BaseModel):
    question: str


@app.get("/health")
def health_check():
    return {"status": "ok"}


# --- PAGINATED SUPABASE FETCH HELPERS (avoids 1,000-row PostgREST cap) ---
def _chunk_list(items: list, size: int):
    for i in range(0, len(items), size):
        yield items[i : i + size]


def fetch_all_sales_meta() -> dict[int, dict]:
    """Paginates all rows from Sales so >1,000 rows are never truncated."""
    sales_meta: dict[int, dict] = {}
    page_size = 1000
    offset = 0

    while True:
        res = execute_db(
            lambda sb, start=offset: sb.table("Sales")
            .select("sales_id, sale_date, period_type")
            .order("sale_date", desc=False)
            .order("sales_id", desc=False)
            .range(start, start + page_size - 1)
            .execute()
        )
        rows = res.data or []
        if not rows:
            break

        for row in rows:
            sid = row.get("sales_id")
            if sid is None:
                continue
            sales_meta[int(sid)] = {
                "sale_date": row.get("sale_date"),
                "period_type": (row.get("period_type") or "daily").lower(),
            }

        if len(rows) < page_size:
            break
        offset += page_size

    return sales_meta


def fetch_product_sales_records(product_id: int) -> list[dict]:
    """Paginates all Sales_List + Sales metadata rows for one product."""
    records: list[dict] = []
    page_size = 1000
    offset = 0

    while True:
        res = execute_db(
            lambda sb, start=offset: sb.table("Sales_List")
            .select("quantity_sold, Sales(sale_date, period_type)")
            .eq("product_id", product_id)
            .range(start, start + page_size - 1)
            .execute()
        )
        rows = res.data or []
        if not rows:
            break

        for row in rows:
            sale = row.get("Sales")
            if sale and sale.get("sale_date"):
                records.append(
                    {
                        "sale_date": sale["sale_date"],
                        "quantity_sold": int(row.get("quantity_sold") or 0),
                        "period_type": (sale.get("period_type") or "daily").lower(),
                    }
                )

        if len(rows) < page_size:
            break
        offset += page_size

    return records


def fetch_storewide_sales_records(max_daily_days: int = 365) -> dict[int, list[dict]]:
    """Loads monthly/yearly sales plus the most recent daily sales across all products."""
    sales_meta = fetch_all_sales_meta()

    non_daily_ids: list[int] = []
    daily_entries: list[tuple[str, int]] = []
    for sid, meta in sales_meta.items():
        ptype = meta["period_type"]
        if ptype in ("monthly", "yearly"):
            non_daily_ids.append(sid)
        else:
            daily_entries.append((str(meta["sale_date"] or ""), sid))

    daily_entries.sort(key=lambda item: (item[0], item[1]))
    recent_daily_ids = [sid for _, sid in daily_entries[-max_daily_days:]]
    target_sales_ids = non_daily_ids + recent_daily_ids

    records_by_product: dict[int, list[dict]] = {}
    page_size = 1000

    for id_chunk in _chunk_list(target_sales_ids, 25):
        offset = 0
        while True:
            res = execute_db(
                lambda sb, ids=id_chunk, start=offset: sb.table("Sales_List")
                .select("sales_id, product_id, quantity_sold")
                .in_("sales_id", ids)
                .range(start, start + page_size - 1)
                .execute()
            )
            rows = res.data or []
            if not rows:
                break

            for row in rows:
                pid = row.get("product_id")
                sid = row.get("sales_id")
                if pid is None or sid is None:
                    continue
                meta = sales_meta.get(int(sid))
                if not meta or not meta.get("sale_date"):
                    continue
                records_by_product.setdefault(int(pid), []).append(
                    {
                        "sale_date": meta["sale_date"],
                        "quantity_sold": int(row.get("quantity_sold") or 0),
                        "period_type": meta["period_type"],
                    }
                )

            if len(rows) < page_size:
                break
            offset += page_size

    return records_by_product


# --- 3-TIER FORECASTING ENGINE (daily_ml -> monthly_ml -> yearly_baseline) ---
def _distribute_total(total: int, count: int) -> list[int]:
    if count <= 0:
        return []
    total = max(0, int(total))
    base = total // count
    rem = total % count
    return [base + (1 if i < rem else 0) for i in range(count)]


def forecast_product_series(
    records: list[dict], days: int = 7, n_estimators: int = 100
) -> Optional[dict]:
    """Routes a product's sales history to Daily ML, Monthly ML, or Yearly Baseline."""
    if not records:
        return None

    daily_recs: list[dict] = []
    monthly_recs: list[dict] = []
    yearly_recs: list[dict] = []

    for rec in records:
        sale_date = rec.get("sale_date")
        if not sale_date:
            continue
        ptype = (rec.get("period_type") or "daily").lower()
        entry = {
            "sale_date": sale_date,
            "quantity_sold": int(rec.get("quantity_sold") or 0),
        }
        if ptype == "monthly":
            monthly_recs.append(entry)
        elif ptype == "yearly":
            yearly_recs.append(entry)
        else:
            daily_recs.append(entry)

    future_dates = [datetime.now() + timedelta(days=i) for i in range(1, days + 1)]
    mae: Optional[float] = None

    # Tier 1: Daily ML
    if daily_recs:
        df = pd.DataFrame(daily_recs)
        df["transaction_date"] = pd.to_datetime(df["sale_date"])
        df = df.groupby("transaction_date", as_index=False).agg({"quantity_sold": "sum"})
        df = df.sort_values("transaction_date")

        if len(df) >= 3:
            df["day_of_week"] = df["transaction_date"].dt.dayofweek
            df["day_of_month"] = df["transaction_date"].dt.day
            df["month"] = df["transaction_date"].dt.month

            X = df[["day_of_week", "day_of_month", "month"]]
            y = df["quantity_sold"]

            model = RandomForestRegressor(n_estimators=n_estimators, random_state=42)
            model.fit(X, y)

            if len(df) >= 5:
                split = int(len(df) * 0.8)
                eval_model = RandomForestRegressor(
                    n_estimators=n_estimators, random_state=42
                )
                eval_model.fit(X.iloc[:split], y.iloc[:split])
                test_preds = eval_model.predict(X.iloc[split:])
                mae = round(float(mean_absolute_error(y.iloc[split:], test_preds)), 1)
            else:
                mae = round(float(mean_absolute_error(y, model.predict(X))), 1)

            future_X = pd.DataFrame(
                {
                    "day_of_week": [d.weekday() for d in future_dates],
                    "day_of_month": [d.day for d in future_dates],
                    "month": [d.month for d in future_dates],
                }
            )
            predictions = model.predict(future_X)
            daily_preds = [
                max(0, int(round(pred)))
                for pred in cast(list[float], predictions.tolist())
            ]
        else:
            daily_rate = float(df["quantity_sold"].to_numpy(dtype=float).mean())
            total_predicted = max(0, int(round(daily_rate * days)))
            daily_preds = _distribute_total(total_predicted, days)

        model_type = "daily_ml"
        data_period_type = "daily"
        model_note = (
            "Daily Random Forest ML forecast based on day-of-week and seasonal trends."
        )

    # Tier 2: Monthly ML
    elif monthly_recs:
        df = pd.DataFrame(monthly_recs)
        df["transaction_date"] = (
            pd.to_datetime(df["sale_date"]).dt.to_period("M").dt.to_timestamp()
        )
        df = df.groupby("transaction_date", as_index=False).agg({"quantity_sold": "sum"})
        df = df.sort_values("transaction_date")

        if len(df) >= 3:
            df["month"] = df["transaction_date"].dt.month
            df["month_index"] = (
                df["transaction_date"].dt.year * 12 + df["transaction_date"].dt.month
            )

            X = df[["month", "month_index"]]
            y = df["quantity_sold"]

            model = RandomForestRegressor(n_estimators=n_estimators, random_state=42)
            model.fit(X, y)

            if len(df) >= 5:
                split = int(len(df) * 0.8)
                eval_model = RandomForestRegressor(
                    n_estimators=n_estimators, random_state=42
                )
                eval_model.fit(X.iloc[:split], y.iloc[:split])
                test_preds = eval_model.predict(X.iloc[split:])
                monthly_mae = float(mean_absolute_error(y.iloc[split:], test_preds))
            else:
                monthly_mae = float(mean_absolute_error(y, model.predict(X)))
            mae = round(monthly_mae / 30.0, 1)

            unique_ym = sorted({(d.year, d.month) for d in future_dates})
            month_pred_map: dict[tuple[int, int], float] = {}
            pred_X = pd.DataFrame(
                {
                    "month": [m for _, m in unique_ym],
                    "month_index": [yr * 12 + m for yr, m in unique_ym],
                }
            )
            month_preds = model.predict(pred_X)
            for (yr, m), val in zip(
                unique_ym, cast(list[float], month_preds.tolist())
            ):
                month_pred_map[(yr, m)] = max(0.0, val)

            raw_daily = [
                month_pred_map[(d.year, d.month)]
                / calendar.monthrange(d.year, d.month)[1]
                for d in future_dates
            ]
        else:
            avg_month = float(df["quantity_sold"].to_numpy(dtype=float).mean())
            raw_daily = [
                avg_month / calendar.monthrange(d.year, d.month)[1]
                for d in future_dates
            ]

        total_predicted = max(0, int(round(sum(raw_daily))))
        daily_preds = [max(0, int(round(v))) for v in raw_daily]
        if sum(daily_preds) == 0 and total_predicted > 0:
            daily_preds = _distribute_total(total_predicted, days)

        model_type = "monthly_ml"
        data_period_type = "monthly"
        model_note = (
            "Monthly Random Forest ML forecast scaled to daily demand "
            "(upload daily records for weekday seasonality)."
        )

    # Tier 3: Yearly Baseline
    elif yearly_recs:
        df = pd.DataFrame(yearly_recs)
        df["year"] = pd.to_datetime(df["sale_date"]).dt.year
        df = df.groupby("year", as_index=False).agg({"quantity_sold": "sum"})

        avg_yearly = float(df["quantity_sold"].to_numpy(dtype=float).mean())
        daily_rate = avg_yearly / 365.0
        total_predicted = max(0, int(round(daily_rate * days)))
        daily_preds = _distribute_total(total_predicted, days)

        model_type = "yearly_baseline"
        data_period_type = "yearly"
        model_note = (
            "Estimated from yearly average "
            "(upload daily or monthly records for ML forecasting)."
        )
    else:
        return None

    if days >= 84:
        results = []
        for week_idx in range(0, len(daily_preds), 7):
            chunk = daily_preds[week_idx : week_idx + 7]
            week_start = future_dates[week_idx].strftime("%d %b")
            results.append(
                {
                    "date": f"W{week_idx // 7 + 1} ({week_start})",
                    "predicted_demand": int(sum(chunk)),
                }
            )
        granularity = "weekly"
    else:
        results = [
            {
                "date": future_dates[i].strftime("%d %b"),
                "predicted_demand": daily_preds[i],
            }
            for i in range(len(daily_preds))
        ]
        granularity = "daily"

    return {
        "days": days,
        "granularity": granularity,
        "mae": mae,
        "total_predicted": int(sum(daily_preds)),
        "forecast": results,
        "model_type": model_type,
        "data_period_type": data_period_type,
        "model_note": model_note,
    }


# --- 1. SINGLE-PRODUCT ML FORECAST (FOR CHART: 7D / 28D / 12W) ---
@app.get("/forecast/{product_name}")
def get_forecast(product_name: str, days: int = 7):
    print(f"--- DEBUG: Searching Supabase for '{product_name}' ({days} days) ---")

    product_res = execute_db(
        lambda sb: sb.table("Product")
        .select("product_id")
        .eq("product_name", product_name)
        .execute()
    )
    if not product_res.data:
        print(f"--- DEBUG: '{product_name}' not found in Product table! ---")
        raise HTTPException(status_code=404, detail="Product not found in database")

    product_id = product_res.data[0]["product_id"]
    records = fetch_product_sales_records(product_id)

    if not records:
        raise HTTPException(
            status_code=404, detail="No historical sales data found for this product"
        )

    result = forecast_product_series(records, days=days, n_estimators=100)
    if not result:
        raise HTTPException(
            status_code=404, detail="No valid historical sales dates found for this product"
        )

    return {
        "product": product_name,
        **result,
    }


# --- 2. STORE-WIDE ML FORECAST HELPER ---
def build_storewide_summary(days: int = 7, force_refresh: bool = False):
    """Runs a 3-tier forecast for every product and compares it against live stock."""
    now = time.time()
    if not force_refresh:
        with _cache_lock:
            cached = _summary_cache.get(days)
            if cached and cached[0] > now:
                return cached[1]

    prod_res = execute_db(
        lambda sb: sb.table("Product")
        .select("product_id, product_name, current_stock, reorder_level, cost_price, product_price")
        .execute()
    )
    products = prod_res.data or []
    records_by_product = fetch_storewide_sales_records(max_daily_days=365)

    summary = []
    for p in products:
        pid = int(p["product_id"])
        name = p["product_name"]
        current_stock = int(p.get("current_stock") or 0)
        reorder_level = int(p.get("reorder_level") or 0)

        recs = records_by_product.get(pid, [])
        forecast_res = forecast_product_series(recs, days=days, n_estimators=50)
        if forecast_res:
            predicted_7d = forecast_res["total_predicted"]
            model_type = forecast_res["model_type"]
        else:
            predicted_7d = 0
            model_type = "no_sales"

        shortfall = max(0, predicted_7d - current_stock)
        status = (
            "CRITICAL"
            if shortfall > 0
            else ("LOW_STOCK" if current_stock < reorder_level else "OK")
        )
        cost_rm = float(p.get("cost_price") or 0)

        summary.append(
            {
                "product": name,
                "stock": current_stock,
                "reorder_level": reorder_level,
                "predicted_7d_demand": predicted_7d,
                "suggested_restock_qty": shortfall,
                "cost_rm": cost_rm,
                "est_restock_cost_rm": round(shortfall * cost_rm, 2),
                "status": status,
                "model_type": model_type,
            }
        )

    # Put the most urgent restocks at the top
    summary.sort(key=lambda x: (-x["suggested_restock_qty"], x["stock"]))

    with _cache_lock:
        _summary_cache[days] = (time.time() + SUMMARY_CACHE_TTL_SECONDS, summary)

    return summary


@app.get("/forecast-all")
def get_storewide_forecast(refresh: bool = False):
    return {"summary": build_storewide_summary(force_refresh=refresh)}


# --- 3. AI ASSISTANT ENDPOINT ---
@app.post("/ask-ai")
def ask_ai(payload: AIQuestion):
    llm_client = get_llm_client()
    if not llm_client:
        raise HTTPException(
            status_code=500,
            detail="LLM_API_KEY or OPENAI_API_KEY is missing in your .env file.",
        )

    api_key = (
        os.environ.get("LLM_API_KEY")
        or os.environ.get("OPENAI_API_KEY")
        or ""
    ).strip()
    is_openrouter = api_key.startswith("sk-or-")
    default_model = "openai/gpt-4o-mini" if is_openrouter else "gpt-4o-mini"
    llm_model = (os.environ.get("LLM_MODEL") or default_model).strip()
    reasoning_effort = (os.environ.get("LLM_REASONING_EFFORT") or "").strip()
    store_summary = build_storewide_summary()

    system_message = (
        "You are StashCast AI, a practical inventory advisor for an SME retail manager in Malaysia (currency: RM). "
        "You are given live inventory and 7-day Machine Learning demand forecasts for the whole store. "
        "Rules:\n"
        "1. Rely strictly on the provided JSON numbers—never invent products or quantities.\n"
        "2. Prioritize items with status CRITICAL or LOW_STOCK (focus on the top 10 most urgent if there are many).\n"
        "3. When recommending restocks, state the product name, current stock, 7-day predicted demand, "
        "suggested restock quantity, and est_restock_cost_rm.\n"
        "4. Note when an item's forecast uses monthly_ml or yearly_baseline so the manager knows its confidence level.\n"
        "5. Keep answers short, scannable, and formatted with Markdown bullet points."
    )

    user_message = (
        f"STORE INVENTORY & 7-DAY ML FORECAST:\n{json.dumps(store_summary)}\n\n"
        f"MANAGER QUESTION: {payload.question}"
    )

    try:
        request_kwargs = {
            "model": llm_model,
            "messages": [
                {"role": "system", "content": system_message},
                {"role": "user", "content": user_message},
            ],
            "temperature": 0.2,
            "max_tokens": 8000,
        }
        if reasoning_effort:
            request_kwargs["extra_body"] = {"reasoning": {"effort": reasoning_effort}}

        completion = llm_client.chat.completions.create(**request_kwargs)
        choice = completion.choices[0]
        answer = choice.message.content
        print(f"--- FINISH REASON: {choice.finish_reason} ---")
        print("--- LLM ANSWER ---", answer)
        return {"answer": answer or "The AI returned an empty response. Try asking again."}
    except Exception as e:
        print(f"--- LLM ERROR: {e} ---")
        raise HTTPException(status_code=500, detail=f"LLM request failed: {str(e)}")
