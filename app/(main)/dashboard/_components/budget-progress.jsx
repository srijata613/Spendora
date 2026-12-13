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
    currentExpenses !== null &&
    currentExpenses !== undefined &&
    Number.isFinite(Number(currentExpenses));

  const spent = hasVerifiedExpenses
    ? Number(currentExpenses)
    : null;

  const rawPercentage =
    budget > 0 && spent !== null
      ? (spent / budget) * 100
      : 0;

  const barPercentage = Math.min(
    Math.max(rawPercentage, 0),
    100
  );

  const isOverspent =
    budget > 0 &&
    spent !== null &&
    spent > budget;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Monthly Budget</CardTitle>

        {budget > 0 && (
          <CreateBudgetDrawer
            currency={currency}
            initialAmount={budget}
          >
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
          <CreateBudgetDrawer
            currency={currency}
            initialAmount={0}
          >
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
              Spending total unavailable until exchange rates
              can be verified.
            </p>
          </div>
        ) : (
          <>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground">
                {formatCurrency(spent, currency)} spent
              </span>

              <span
                className={
                  isOverspent
                    ? "font-semibold text-red-500"
                    : "text-muted-foreground"
                }
              >
                {rawPercentage.toFixed(1)}%
              </span>
            </div>

            <div
              className="h-2 w-full overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-label="Monthly budget usage"
              aria-valuenow={Math.min(rawPercentage, 100)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={`h-2 rounded-full transition-all ${
                  isOverspent
                    ? "bg-red-500"
                    : rawPercentage >= 80
                      ? "bg-amber-500"
                      : "bg-green-500"
                }`}
                style={{
                  width: `${barPercentage}%`,
                }}
              />
            </div>

            {isOverspent ? (
              <p className="mt-2 text-xs font-medium text-red-500">
                You are{" "}
                {formatCurrency(spent - budget, currency)}{" "}
                over your monthly budget.
              </p>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">
                {formatCurrency(budget - spent, currency)}{" "}
                remaining
              </p>
            )}

            <p className="mt-1 text-xs text-muted-foreground">
              Monthly limit: {formatCurrency(budget, currency)}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}