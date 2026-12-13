export const dynamic = "force-dynamic";

import { getUserAccounts, getDashboardData } from "@/actions/dashboard";
import { getCurrentBudget } from "@/actions/budget";
import { getCategoryBudgets } from "@/actions/category-budget";
import { getCategorySpending } from "@/actions/category-spending";
import { getUpcomingBills } from "@/actions/bills";
import { getDebtPlannerData } from "@/actions/debt";
import { getFinancialHealthScore } from "@/actions/financial-health";
import { getSpendingInsights } from "@/actions/spending-insights";
import { getAnomalyInsights } from "@/actions/anomaly-insights";

import { AccountCard } from "./_components/account-card";
import { CreateAccountDrawer } from "@/components/create-account-drawer";
import { BudgetProgress } from "./_components/budget-progress";
import { DashboardOverview } from "./_components/transaction-overview";
import { SubscriptionCard } from "./_components/subscription-card";
import CategoryBudgetCard from "./_components/category-budget-card";
import CreateCategoryBudgetDrawer from "@/components/create-category-budget-drawer";
import UpcomingBills from "./_components/upcoming-bills";
import CreateBillDrawer from "@/components/create-bill-drawer";
import DebtPlanner from "./_components/debt-planner";
import FinancialHealthCard from "./_components/financial-health-card";
import SpendingInsightsCard from "./_components/spending-insights-card";
import AnomalyCard from "./_components/anomaly-card";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

export default async function DashboardPage() {
  const [
    accounts,
    dashboardData,
    categoryBudgets,
    categorySpending,
    upcomingBills,
    debtPlannerData,
    financialHealth,
    insights,
    anomalies,
  ] = await Promise.all([
    getUserAccounts(),
    getDashboardData(),
    getCategoryBudgets(),
    getCategorySpending(),
    getUpcomingBills(),
    getDebtPlannerData(),
    getFinancialHealthScore(),
    getSpendingInsights(),
    getAnomalyInsights(),
  ]);

  const transactions = dashboardData?.transactions || [];
  const subscriptions = dashboardData?.subscriptions || [];
  const baseCurrency = dashboardData?.baseCurrency || "USD";

  const budgetData = await getCurrentBudget();

  return (
    <div className="space-y-8">
      {!dashboardData?.conversionAvailable && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200"
        >
          Live reference exchange rates are currently unavailable.
          Account-level amounts remain in their original currencies;
          cross-currency totals are hidden until rates can be verified.
        </div>
      )}

      {dashboardData?.rateDate && (
        <p className="text-xs text-muted-foreground">
          Cross-currency figures use the latest published reference
          rates dated {dashboardData.rateDate}. They are not
          historical transaction-date exchange rates.
        </p>
      )}

      <FinancialHealthCard score={financialHealth} />

      <SpendingInsightsCard insights={insights} />

      <AnomalyCard anomalies={anomalies} />

      <BudgetProgress
        initialBudget={budgetData.budget}
        currentExpenses={budgetData.currentExpenses}
        currency={budgetData.currency || baseCurrency}
        conversionAvailable={budgetData.conversionAvailable}
      />

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">
              Category Budgets
            </h2>

            <p className="text-sm text-muted-foreground">
              Track spending against your category limits.
            </p>
          </div>

          <CreateCategoryBudgetDrawer currency={baseCurrency}>
            <Button variant="outline" size="sm">
              <Plus className="mr-1 h-4 w-4" />
              Add Budget
            </Button>
          </CreateCategoryBudgetDrawer>
        </div>

        {(
          categorySpending?.conversionAvailable === false ||
          categoryBudgets.some(
            (budget) => budget.conversionAvailable === false
          )
        ) && (
          <p className="rounded-lg border border-amber-200 p-3 text-sm text-amber-800">
            Some category totals cannot currently be compared because
            exchange rates could not be verified. You can still edit
            a limit when its currency conversion is available.
          </p>
        )}

        {categoryBudgets.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {categoryBudgets.map((budget) => {
              const spendingAvailable =
                categorySpending?.conversionAvailable !== false;

              const currentSpent = spendingAvailable
                ? categorySpending.current.find(
                    (item) =>
                      item.category?.toLowerCase() ===
                      budget.category?.toLowerCase()
                  )?.amount ?? 0
                : null;

              const previousSpent = spendingAvailable
                ? categorySpending.previous.find(
                    (item) =>
                      item.category?.toLowerCase() ===
                      budget.category?.toLowerCase()
                  )?.amount ?? 0
                : null;

              const rollover =
                budget.rollover &&
                budget.amount !== null &&
                previousSpent !== null
                  ? Math.max(
                      Number(budget.amount) - previousSpent,
                      0
                    )
                  : 0;

              const limit =
                budget.amount === null
                  ? null
                  : Number(budget.amount) + rollover;

              return (
                <CategoryBudgetCard
                  key={budget.id}
                  budget={budget}
                  spent={currentSpent}
                  limit={limit}
                  rolloverAmount={rollover}
                />
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No category budgets yet.
          </p>
        )}
      </section>

      <SubscriptionCard
        subscriptions={subscriptions}
        total={dashboardData?.totalMonthlySubscriptions}
        currency={baseCurrency}
        conversionAvailable={
          dashboardData?.conversionAvailable !== false
        }
      />

      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">
              Upcoming Bills
            </h2>

            <p className="text-sm text-muted-foreground">
              Review due dates and mark payments when completed.
            </p>
          </div>

          <CreateBillDrawer currency={baseCurrency}>
            <Button variant="outline" size="sm">
              <Plus className="mr-1 h-4 w-4" />
              Add Bill
            </Button>
          </CreateBillDrawer>
        </div>

        <UpcomingBills bills={upcomingBills || []} />
      </section>

      <DebtPlanner
        debts={debtPlannerData?.debts || []}
        currency={debtPlannerData?.currency || baseCurrency}
        plan={debtPlannerData?.plan}
        conversionAvailable={
          debtPlannerData?.conversionAvailable !== false
        }
      />

      <DashboardOverview
        accounts={accounts}
        transactions={transactions}
      />

      <section
        id="accounts"
        className="scroll-mt-24 space-y-4"
      >
        <div>
          <h2 className="text-lg font-semibold">
            Your Accounts
          </h2>

          <p className="text-sm text-muted-foreground">
            Balances are displayed in each account&apos;s original currency.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <CreateAccountDrawer>
            <Card className="h-full cursor-pointer border-dashed transition-colors hover:border-primary hover:bg-muted/40">
              <CardContent className="flex min-h-40 h-full flex-col items-center justify-center pt-5 text-muted-foreground">
                <Plus className="mb-2 h-10 w-10" />

                <p className="text-sm font-medium">
                  Add New Account
                </p>
              </CardContent>
            </Card>
          </CreateAccountDrawer>

          {accounts.map((account) => (
            <AccountCard
              key={account.id}
              account={account}
              currentUserId={account.currentUserId}
            />
          ))}
        </div>
      </section>
    </div>
  );
}