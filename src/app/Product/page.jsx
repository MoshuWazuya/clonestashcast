import PageContainer from "@/components/layout/page-container";
import { DataTable } from "@/components/data-table";

export default function ProductPage() {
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
            </p>
          </div>
        </div>

        {/* Items Table */}
        <div className="flex flex-1 flex-col">
          <DataTable data={[]} />
        </div>
      </div>
    </PageContainer>
  );
}
