"use client";

import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis, ReferenceDot } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { supabase } from "@/supabaseClient";

const chartConfig = {
  total: {
    label: "Total Sales",
    color: "var(--chart-2)",
  },
};

export function OverviewLineChart({ selectedYear }) {
  const [chartData, setChartData] = useState([]);

  useEffect(() => {
    const fetchYearlySales = async () => {
      const { data, error } = await supabase
        .from("upload_log")
        .select("year, total_amount")
        .order("year", { ascending: true });

      if (error) {
        console.error("Error fetching yearly sales:", error);
        return;
      }

      // Group by year (in case of duplicate uploads for same year)
      const yearMap = {};
      (data || []).forEach((row) => {
        if (yearMap[row.year]) {
          yearMap[row.year] += Number(row.total_amount) || 0;
        } else {
          yearMap[row.year] = Number(row.total_amount) || 0;
        }
      });

      const formatted = Object.entries(yearMap).map(([year, total]) => ({
        year: year.toString(),
        total: parseFloat(total.toFixed(2)),
        isSelected: parseInt(year) === selectedYear,
      }));

      setChartData(formatted);
    };

    fetchYearlySales();
  }, [selectedYear]);

  // Find the selected year's data point for the highlight dot
  const selectedPoint = chartData.find((d) => d.isSelected);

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
          dataKey="year"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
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
        <Line
          dataKey="total"
          type="natural"
          stroke="var(--color-total)"
          strokeWidth={2}
          dot={(props) => {
            const { cx, cy, payload } = props;
            const isSelected = payload?.isSelected;
            return (
              <circle
                cx={cx}
                cy={cy}
                r={isSelected ? 7 : 4}
                fill={isSelected ? "var(--color-total)" : "var(--color-total)"}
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
