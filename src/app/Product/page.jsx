"use client";

import { useEffect, useState } from "react";
import PageContainer from "@/components/layout/page-container";
import { DataTable } from "@/components/general/data-table";
import { supabase } from "@/supabaseClient";

export default function ProductPage() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProducts = async () => {
      const { data, error } = await supabase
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

      if (error) {
        console.error("Error fetching products:", error);
      } else {
        // Map Supabase data to DataTable's expected schema
        const mapped = (data || []).map((p) => ({
          id: p.product_id,
          header: p.product_name,
          type: p.Category?.category_name || null,
          status:
            p.current_stock <= 0
              ? "Out of Stock"
              : p.current_stock <= p.reorder_level
                ? "Low Stock"
                : "In Stock",
          target: p.reorder_level ?? 0,
          limit: p.current_stock ?? 0,
        }));
        setProducts(mapped);
      }
      setLoading(false);
    };

    fetchProducts();
  }, []);

  return (
    <PageContainer>
      <div className="flex flex-1 flex-col gap-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Products
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Manage and view your inventory items and product catalog.
              {!loading && ` (${products.length} items)`}
            </p>
          </div>
        </div>

        {/* Items Table */}
        <div className="flex flex-1 flex-col">
          <DataTable data={products} />
        </div>
      </div>
    </PageContainer>
  );
}
