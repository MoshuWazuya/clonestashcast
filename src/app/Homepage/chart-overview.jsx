"use client";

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
import { supabase } from "@/supabaseClient";
import { OverviewBarChart } from "./chart-bar";
import { OverviewLineChart } from "./chart-line";

export function OverviewChartTabs() {
  const [availableYears, setAvailableYears] = useState([]);
  const [selectedYear, setSelectedYear] = useState(null);

  // Fetch available years from upload_log
  useEffect(() => {
    const fetchYears = async () => {
      const { data, error } = await supabase
        .from("upload_log")
        .select("year")
        .order("year", { ascending: false });

      if (error) {
        console.error("Error fetching years:", error);
        return;
      }

      // Deduplicate years
      const uniqueYears = [...new Set((data || []).map((d) => d.year))];
      setAvailableYears(uniqueYears);

      // Default to the most recent year
      if (uniqueYears.length > 0 && !selectedYear) {
        setSelectedYear(uniqueYears[0]);
      }
    };

    fetchYears();
  }, []);

  return (
    <Card className="w-full">
      <Tabs defaultValue="products">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Overview</CardTitle>
              <CardDescription>
                {selectedYear
                  ? `Sales overview for ${selectedYear}`
                  : "Upload sales records to view charts"}
              </CardDescription>
            </div>
            <div className="flex items-center gap-3">
              {/* Year Picker */}
              {availableYears.length > 0 && (
                <select
                  value={selectedYear || ""}
                  onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                  className="px-3 py-1.5 rounded-md border border-border bg-background text-sm text-foreground"
                >
                  {availableYears.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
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
            <OverviewBarChart selectedYear={selectedYear} />
          </TabsContent>
          <TabsContent value="total" className="mt-0">
            <OverviewLineChart selectedYear={selectedYear} />
          </TabsContent>
        </CardContent>
      </Tabs>
    </Card>
  );
}
