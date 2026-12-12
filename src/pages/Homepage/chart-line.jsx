
import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { CURRENCY_SYMBOL, formatCurrency } from "@/config/stashcast-config";

const chartConfig = {
  total: {
    label: "Total Sales",
    color: "var(--chart-2)",
  },
};

export function OverviewLineChart({
  selectedYear,
  selectedMonth = "all",
  yearlyTotals,
}) {
  const [chartData, setChartData] = useState([]);

  useEffect(() => {
    const controller = new AbortController();

    if (!selectedMonth || selectedMonth === "all") {
      if (Array.isArray(yearlyTotals)) {
        const formatted = yearlyTotals.map((row) => ({
          label: String(row.year),
          total: parseFloat((Number(row.total) || 0).toFixed(2)),
          isSelected: parseInt(row.year, 10) === selectedYear,
        }));
        setChartData(formatted);
        return () => controller.abort();
      }

      const fetchYearlySales = async () => {
        try {
          const res = await fetch("/api/sales/overview", {
            signal: controller.signal,
          });
          if (!res.ok) return;
          const data = await res.json();
          const formatted = (data.yearlyTotals || []).map((row) => ({
            label: String(row.year),
            total: parseFloat((Number(row.total) || 0).toFixed(2)),
            isSelected: parseInt(row.year, 10) === selectedYear,
          }));
          setChartData(formatted);
        } catch (err) {
          if (err.name !== "AbortError") {
            console.error("Error fetching yearly sales:", err);
          }
        }
      };

      fetchYearlySales();
      return () => controller.abort();
    }

    if (!selectedYear) {
      setChartData([]);
      return () => controller.abort();
    }

    setChartData([]);
    const fetchTrend = async () => {
      try {
        const params = new URLSearchParams({
          year: String(selectedYear),
          month: String(selectedMonth),
        });
        const res = await fetch(`/api/sales/trend?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setChartData([]);
          return;
        }
        const data = await res.json();
        setChartData(Array.isArray(data.points) ? data.points : []);
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Error fetching sales trend:", err);
          setChartData([]);
        }
      }
    };

    fetchTrend();
    return () => controller.abort();
  }, [selectedYear, selectedMonth, yearlyTotals]);

  return (
    <ChartContainer config={chartConfig} className="min-h-[300px] w-full">
      <LineChart
        accessibilityLayer
        data={chartData}
        margin={{
          left: 12,
          right: 12,
        }}
      >
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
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
        <Line
          dataKey="total"
          type="natural"
          stroke="var(--color-total)"
          strokeWidth={2}
          dot={(props) => {
            const { cx, cy, payload, index } = props;
            const isSelected = payload?.isSelected;
            return (
              <circle
                key={payload?.date ?? payload?.label ?? index}
                cx={cx}
                cy={cy}
                r={isSelected ? 7 : 4}
                fill="var(--color-total)"
                stroke={isSelected ? "var(--background)" : "none"}
                strokeWidth={isSelected ? 3 : 0}
              />
            );
          }}
          activeDot={{
            r: 6,
          }}
        />
      </LineChart>
    </ChartContainer>
  );
}
