
"use server";

import { getDashboardData } from "@/actions/dashboard";
import { getCategoryBudgets } from "@/actions/category-budget";
import { getCategorySpending } from "@/actions/category-spending";
import { generateSpendingInsights } from "@/lib/ai/spending-insights";

export async function getSpendingInsights() {
  const [
    dashboardData,
    categoryBudgets,
    categorySpending,
  ] = await Promise.all([
    getDashboardData(),
    getCategoryBudgets(),
    getCategorySpending(),
  ]);

  if (
    !dashboardData?.conversionAvailable ||
    !categorySpending?.conversionAvailable ||
    categoryBudgets.some(
      (budget) => budget.conversionAvailable === false
    )
  ) {
    return [];
  }

  const now = new Date();

  const currentStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    1
  );

  const nextStart = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    1
  );

  const previousStart = new Date(
    now.getFullYear(),
    now.getMonth() - 1,
    1
  );

  let currentMonthExpenses = 0;
  let previousMonthExpenses = 0;

  for (const transaction of dashboardData.transactions || []) {
    if (
      transaction.type !== "EXPENSE" ||
      transaction.status !== "COMPLETED"
    ) {
      continue;
    }

    if (transaction.normalizedAmount === null) continue;

    const date = new Date(transaction.date);

    if (date >= currentStart && date < nextStart) {
      currentMonthExpenses += transaction.normalizedAmount;
    } else if (date >= previousStart && date < currentStart) {
      previousMonthExpenses += transaction.normalizedAmount;
    }
  }

  return generateSpendingInsights({
    currentMonthExpenses,
    previousMonthExpenses,
    categorySpending: categorySpending.current || [],
    categoryBudgets,
  });
}
