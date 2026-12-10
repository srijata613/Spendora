
"use client";

import CreateBudgetDrawer from "@/components/create-budget-drawer";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Pencil } from "lucide-react";
import { formatCurrency } from "@/lib/currency-format";

export function BudgetProgress({
  initialBudget,
  currentExpenses,
  currency = "USD",
  conversionAvailable = true,
}) {
  const budget = Number(initialBudget || 0);

  const hasVerifiedExpenses =
    conversionAvailable &&
    Number.isFinite(Number(currentExpenses));

  const spent = hasVerifiedExpenses
    ? Number(currentExpenses)
    : null;

  const percentage =
    budget > 0 && spent !== null
      ? Math.min((spent / budget) * 100, 100)
      : 0;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Monthly Budget</CardTitle>

        {budget > 0 && (
          <CreateBudgetDrawer currency={currency}>
            <button
              type="button"
              className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Edit monthly budget"
            >
              <Pencil className="h-4 w-4" />
            </button>
          </CreateBudgetDrawer>
        )}
      </CardHeader>

      <CardContent>
        {budget === 0 ? (
          <CreateBudgetDrawer currency={currency}>
            <button
              type="button"
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              Set monthly budget
            </button>
          </CreateBudgetDrawer>
        ) : !hasVerifiedExpenses ? (
          <div className="space-y-2">
            <p className="font-semibold">
              {formatCurrency(budget, currency)} monthly limit
            </p>

            <p className="text-sm text-muted-foreground">
              Spending total unavailable until exchange rates can be verified.
            </p>
          </div>
        ) : (
          <>
            <p className="mb-2 text-sm text-muted-foreground">
              {formatCurrency(spent, currency)} of{" "}
              {formatCurrency(budget, currency)} spent
            </p>

            <div className="h-2 w-full rounded-full bg-muted">
              <div
                className={`h-2 rounded-full ${
                  percentage >= 100
                    ? "bg-red-500"
                    : percentage >= 80
                      ? "bg-amber-500"
                      : "bg-green-500"
                }`}
                style={{ width: `${percentage}%` }}
              />
            </div>

            <p className="mt-2 text-xs text-muted-foreground">
              {formatCurrency(
                Math.max(budget - spent, 0),
                currency
              )}{" "}
              remaining
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
