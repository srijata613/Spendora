export const dynamic = "force-dynamic";

import { getAnalyticsOverview } from "@/actions/analytics";
import AnalyticsDashboard from "@/components/analytics-dashboard";

export const metadata = {
  title: "Analytics",
};

export default async function AnalyticsPage() {
  const data = await getAnalyticsOverview();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Analytics & Forecasting
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Understand your recorded cash flow, spending patterns,
          and historical averages.
        </p>
      </div>

      <AnalyticsDashboard data={data} />
    </div>
  );
}