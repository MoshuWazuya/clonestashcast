"use client";

import { useEffect, useState } from "react";
import PageContainer from "@/components/layout/page-container";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DataTable } from "@/components/general/data-table";
import { OverviewChartTabs } from "./chart-overview";
import { supabase } from "@/supabaseClient";

export default function Homepage() {
  const [products, setProducts] = useState([]);
  const [stats, setStats] = useState({
    totalSales: 0,
    totalItems: 0,
    lowStocks: 0,
    mediumStocks: 0,
  });

  useEffect(() => {
    const fetchDashboardData = async () => {
      // 1. Fetch total sales from upload_log
      const { data: uploadLogs } = await supabase
        .from("upload_log")
        .select("total_amount");

      const totalSales = (uploadLogs || []).reduce(
        (sum, log) => sum + (Number(log.total_amount) || 0),
        0
      );

      // 2. Fetch products for DataTable and stock stats
      const { data: productData, error: productErr } = await supabase
        .from("Product")
        .select(`
          product_id,
          stock_code,
          product_name,
          product_price,
          cost_price,
          current_stock,
          reorder_level,
          Category (
            category_name
          )
        `)
        .order("product_name", { ascending: true });

      if (productErr) {
        console.error("Error fetching products for dashboard:", productErr);
        return;
      }

      const rawProducts = productData || [];
      const mapped = rawProducts.map((p) => {
        const stock = p.current_stock ?? 0;
        const reorder = p.reorder_level ?? 0;
        let status = "In Stock";
        if (stock <= 0) status = "Out of Stock";
        else if (stock <= reorder) status = "Low Stock";

        return {
          id: p.product_id,
          header: p.product_name,
          type: p.Category?.category_name || null,
          status,
          target: reorder,
          limit: stock,
        };
      });

      setProducts(mapped);

      // 3. Compute stats
      const lowCount = rawProducts.filter(
        (p) => (p.current_stock ?? 0) <= (p.reorder_level ?? 0) && (p.current_stock ?? 0) > 0
      ).length;

      const medCount = rawProducts.filter(
        (p) => (p.current_stock ?? 0) > (p.reorder_level ?? 0)
      ).length;

      setStats({
        totalSales,
        totalItems: rawProducts.length,
        lowStocks: lowCount,
        mediumStocks: medCount,
      });
    };

    fetchDashboardData();
  }, []);

  return (
    <PageContainer>
      <div className="flex flex-1 flex-col gap-6">
        {/* Welcome Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Welcome back
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Here is what is happening with your store today.
            </p>
          </div>
        </div>

        {/* Stat Cards Grid */}
        <div className="*:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card dark:*:data-[slot=card]:bg-card grid grid-cols-1 gap-4 *:data-[slot=card]:bg-gradient-to-t *:data-[slot=card]:shadow-xs md:grid-cols-2 lg:grid-cols-4">
          <Card className="@container/card">
            <CardHeader>
              <CardDescription>Total Sales</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
                ${stats.totalSales.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card className="@container/card">
            <CardHeader>
              <CardDescription>Total Items Registered</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
                {stats.totalItems.toLocaleString()}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card className="@container/card">
            <CardHeader>
              <CardDescription>Low Stocks</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
                {stats.lowStocks}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card className="@container/card">
            <CardHeader>
              <CardDescription>Medium Stocks</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">
                {stats.mediumStocks}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        {/* Bar Chart / Line Chart */}
        <OverviewChartTabs />

        {/* Items Table */}
        <div className="flex flex-1 flex-col">
          <DataTable data={products} showToolbar={false} />
        </div>
      </div>
    </PageContainer>
  );
}
