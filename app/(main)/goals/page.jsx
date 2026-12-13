export const dynamic = "force-dynamic";

import { getSavingsGoalsPageData } from "@/actions/savings-goals";
import SavingsGoalsDashboard from "@/components/savings-goals-dashboard";

export const metadata = {
  title: "Savings Goals",
};

export default async function SavingsGoalsPage() {
  const data = await getSavingsGoalsPageData();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Savings Goals
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Set targets, record savings allocations and track your
          progress over time.
        </p>
      </div>

      <SavingsGoalsDashboard
        initialGoals={data.goals}
        accounts={data.accounts}
        transactions={data.transactions}
        currency={data.currency}
      />
    </div>
  );
}