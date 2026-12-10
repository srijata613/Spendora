
"use server";

import { getDashboardData } from "@/actions/dashboard";
import { detectSpendingAnomalies } from "@/lib/ai/anomaly-detector";

export async function getAnomalyInsights() {
  const dashboardData = await getDashboardData();

  if (!dashboardData?.conversionAvailable) {
    return [];
  }

  return detectSpendingAnomalies(
    dashboardData.transactions || [],
    dashboardData.baseCurrency || "USD"
  );
}
