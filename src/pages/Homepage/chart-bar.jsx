
import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { CURRENCY_SYMBOL, formatCurrency } from "@/config/stashcast-config";

const chartConfig = {
  sales: {
    label: "Sales",
    color: "var(--chart-1)",
  },
};

export function OverviewBarChart({ selectedYear, selectedMonth = "all" }) {
  const [chartData, setChartData] = useState([]);

  useEffect(() => {
    if (!selectedYear) {
      setChartData([]);
      return;
    }

    setChartData([]);
    const controller = new AbortController();

    const fetchProductSales = async () => {
      try {
        const params = new URLSearchParams({
          year: String(selectedYear),
        });
        if (selectedMonth && selectedMonth !== "all") {
          params.set("month", String(selectedMonth));
        }

        const res = await fetch(`/api/sales/products?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          console.error("Error fetching product sales:", res.status);
          setChartData([]);
          return;
        }
        const data = await res.json();
        setChartData(Array.isArray(data.products) ? data.products : []);
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Error fetching product sales:", err);
          setChartData([]);
        }
      }
    };

    fetchProductSales();
    return () => controller.abort();
  }, [selectedYear, selectedMonth]);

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
            value >= 1000
              ? `${CURRENCY_SYMBOL} ${(value / 1000).toFixed(0)}k`
              : `${CURRENCY_SYMBOL} ${value}`
          }
        />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              formatter={(value) => formatCurrency(value)}
            />
          }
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
