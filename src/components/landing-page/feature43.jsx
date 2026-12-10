import { cn } from "cn";
import { Button } from "@/components/ui/button";

const defaultProps = {
  heading: "Everything your store needs to stay stocked",
  features: [
    {
      title: "Yearly CSV Uploads",
      description:
        "You can import your annales ual sdata from your e-commerce platform in a CSV file. Our system will automatically process and analyze the data to provide you with valuable insights",
    },
    {
      title: "Low-Stock Alerts",
      description:
        "Compare stock on hand against reorder levels automatically to catch low and out-of-stock items early.",
    },
    {
      title: "Sales Trend Charts",
      description:
        "Identify top performing producs and track seasonal revenue shiffts with interactive bar and line charts",
    },
    {
      title: "Central Product Catalog",
      description:
        "Store every item's category, price, reorder target, and stock status organized in one searchable table.",
    },
    {
      title: "Custome Kanban Board",
      description:
        "Track deadlines, and set reminders for your restock and inventory notes ",
    },
    {
      title: "StashCast AI Assistant",
      description:
        "Ask questions inside your workspace about CSV imports, inventory practices, and demand forecasting anytime.",
    },
    
  ],
};

const MAX_FEATURES = 6;

const Feature43 = (props) => {
  const { heading, buttons, features, className } = {
    ...defaultProps,
    ...props,
  };
  const items = (features ?? []).slice(0, MAX_FEATURES);

  return (
    <section className={cn("py-16 md:py-20", className)}>
      <div className="container mx-auto px-4 md:px-6">
        {heading && (
          <div className="mx-auto mb-16 max-w-3xl text-center">
            <h2 className="text-4xl font-semibold tracking-tight text-pretty lg:text-5xl">
              {heading}
            </h2>
          </div>
        )}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {items.map((feature, i) => (
            <article
              key={i}
              className="flex flex-col rounded-lg border border-border bg-muted/35 p-6"
            >
              <h3 className="mb-3 text-3xl font-bold tracking-tight text-foreground">
                {feature.title}
              </h3>
              <p className="text-sm leading-relaxed text-foreground/75">
                {feature.description}
              </p>
            </article>
          ))}
        </div>
        {buttons?.primary?.url && (
          <div className="mt-16 flex justify-center">
            <Button size="lg" render={<a href={buttons.primary.url} />} nativeButton={false}>{buttons.primary.text}</Button>
          </div>
        )}
      </div>
    </section>
  );
};

export { Feature43 };
