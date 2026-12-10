"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { supabase } from "@/supabaseClient";

const chartConfig = {
  sales: {
    label: "Sales",
    color: "var(--chart-1)",
  },
};

export function OverviewBarChart({ selectedYear }) {
  const [chartData, setChartData] = useState([]);

  useEffect(() => {
    if (!selectedYear) return;

    const fetchProductSales = async () => {
      // Get the sales_id for the selected year from upload_log
      const { data: logs, error: logError } = await supabase
        .from("upload_log")
        .select("sales_id")
        .eq("year", selectedYear);

      if (logError || !logs || logs.length === 0) {
        console.error("Error fetching upload log:", logError);
        setChartData([]);
        return;
      }

      const salesIds = logs.map((l) => l.sales_id).filter(Boolean);

      if (salesIds.length === 0) {
        setChartData([]);
        return;
      }

      // Get Sales_List entries for those sales, joined with Product
      const { data: salesData, error: salesError } = await supabase
        .from("Sales_List")
        .select(`
          quantity_sold,
          subtotal,
          Product (
            product_name
          )
        `)
        .in("sales_id", salesIds)
        .order("subtotal", { ascending: false })
        .limit(15);

      if (salesError) {
        console.error("Error fetching product sales:", salesError);
        setChartData([]);
        return;
      }

      const formatted = (salesData || []).map((row) => ({
        product: row.Product?.product_name?.length > 20
          ? row.Product.product_name.slice(0, 20) + "…"
          : row.Product?.product_name || "Unknown",
        sales: parseFloat(row.subtotal) || 0,
      }));

      setChartData(formatted);
    };

    fetchProductSales();
  }, [selectedYear]);

  return (
    <ChartContainer config={chartConfig} className="min-h-[300px] w-full">
      <BarChart accessibilityLayer data={chartData}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="product"
          tickLine={false}
          tickMargin={10}
          axisLine={false}
          angle={-35}
          textAnchor="end"
          height={80}
          fontSize={11}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          tickFormatter={(value) =>
            value >= 1000 ? `$${(value / 1000).toFixed(0)}k` : `$${value}`
          }
        />
        <ChartTooltip
          cursor={false}
          content={<ChartTooltipContent formatter={(value) => `$${Number(value).toLocaleString(undefined, { minimumFractionDigits: 2 })}`} />}
        />
        <Bar
          dataKey="sales"
          fill="var(--color-sales)"
          radius={[4, 4, 0, 0]}
        />
      </BarChart>
    </ChartContainer>
  );
}
