export const dynamic = "force-dynamic";

import { getNetWorthPageData } from "@/actions/net-worth";
import NetWorthDashboard from "@/components/net-worth-dashboard";

export const metadata = {
  title: "Net Worth",
};

export default async function NetWorthPage() {
  const data = await getNetWorthPageData();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Net Worth
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Track your accounts, assets, liabilities and overall
          financial position.
        </p>
      </div>

      <NetWorthDashboard initialData={data} />
    </div>
  );
}