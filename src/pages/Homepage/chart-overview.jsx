
import { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { OverviewBarChart } from "./chart-bar";
import { OverviewLineChart } from "./chart-line";

const MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function OverviewChartTabs({
  overview,
  selectedYear,
  onYearChange,
  selectedMonth,
  onMonthChange,
}) {
  const [internalOverview, setInternalOverview] = useState({
    availableYears: [],
    yearlyTotals: [],
    monthlyTotalsByYear: {},
  });
  const [internalYear, setInternalYear] = useState(null);
  const [internalMonth, setInternalMonth] = useState("all");

  // Standalone fallback fetch only when overview prop is not provided
  useEffect(() => {
    if (overview !== undefined) return;

    const controller = new AbortController();

    const fetchOverview = async () => {
      try {
        const res = await fetch("/api/sales/overview", {
          signal: controller.signal,
        });
        if (!res.ok) {
          console.error("Error fetching sales overview:", res.status);
          return;
        }

        const data = await res.json();
        const years = Array.isArray(data.availableYears) ? data.availableYears : [];
        setInternalOverview({
          availableYears: years,
          yearlyTotals: Array.isArray(data.yearlyTotals) ? data.yearlyTotals : [],
          monthlyTotalsByYear: data.monthlyTotalsByYear || {},
        });

        if (years.length > 0) {
          setInternalYear((prev) => prev ?? years[0]);
        }
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Error fetching sales overview:", err);
        }
      }
    };

    fetchOverview();
    return () => controller.abort();
  }, [overview]);

  const activeOverview = overview ?? internalOverview;
  const availableYears = Array.isArray(activeOverview.availableYears)
    ? activeOverview.availableYears
    : [];
  const yearlyTotals = Array.isArray(activeOverview.yearlyTotals)
    ? activeOverview.yearlyTotals
    : [];
  const monthlyTotalsByYear = activeOverview.monthlyTotalsByYear || {};

  const activeYear = onYearChange ? selectedYear : internalYear;
  const activeMonth = onMonthChange ? selectedMonth ?? "all" : internalMonth;
  const handleYearChange = onYearChange ?? setInternalYear;
  const handleMonthChange = onMonthChange ?? setInternalMonth;

  const descriptionText =
    activeYear && activeMonth !== "all"
      ? `Sales overview for ${MONTH_LABELS[Number(activeMonth) - 1]} ${activeYear}`
      : activeYear
        ? `Sales overview for ${activeYear}`
        : "Upload sales records to view charts";

  return (
    <Card className="w-full">
      <Tabs defaultValue="products">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Overview</CardTitle>
              <CardDescription>{descriptionText}</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {/* Year & Month Pickers */}
              {availableYears.length > 0 && (
                <>
                  <select
                    aria-label="Select year"
                    value={activeYear || ""}
                    onChange={(e) => handleYearChange(parseInt(e.target.value, 10))}
                    className="px-3 py-1.5 rounded-md border border-border bg-background text-sm text-foreground"
                  >
                    {availableYears.map((year) => (
                      <option key={year} value={year}>
                        {year}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Select month"
                    value={activeMonth}
                    onChange={(e) => handleMonthChange(e.target.value)}
                    className="px-3 py-1.5 rounded-md border border-border bg-background text-sm text-foreground"
                  >
                    <option value="all">All Months</option>
                    {MONTH_LABELS.map((monthName, idx) => (
                      <option key={idx + 1} value={String(idx + 1)}>
                        {monthName}
                      </option>
                    ))}
                  </select>
                </>
              )}
              <TabsList>
                <TabsTrigger value="products">Product Sales</TabsTrigger>
                <TabsTrigger value="total">Total Sales</TabsTrigger>
              </TabsList>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <TabsContent value="products" className="mt-0">
            <OverviewBarChart
              selectedYear={activeYear}
              selectedMonth={activeMonth}
            />
          </TabsContent>
          <TabsContent value="total" className="mt-0">
            <OverviewLineChart
              selectedYear={activeYear}
              selectedMonth={activeMonth}
              yearlyTotals={yearlyTotals}
              monthlyTotals={
                activeYear ? monthlyTotalsByYear[String(activeYear)] || [] : []
              }
            />
          </TabsContent>
        </CardContent>
      </Tabs>
    </Card>
  );
}
