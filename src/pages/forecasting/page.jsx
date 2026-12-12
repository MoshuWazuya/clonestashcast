import PageContainer from "@/components/layout/page-container";

export default function ForecastingPage() {
  return (
    <PageContainer>
      <div className="flex flex-1 flex-col gap-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Forecasting
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Forecasting charts will be displayed here.
            </p>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border bg-card/40 min-h-[400px]">
          <p className="text-sm text-muted-foreground">
            Forecasting chart area
          </p>
        </div>
      </div>
    </PageContainer>
  );
}
