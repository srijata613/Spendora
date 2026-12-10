
"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Pencil } from "lucide-react";
import EditCategoryBudgetDrawer from "@/components/edit-category-budget-drawer";
import { formatCurrency } from "@/lib/currency-format";

export default function CategoryBudgetCard({
  budget,
  spent,
  limit,
  rollover = 0,
}) {
  const hasVerifiedLimit =
    budget.conversionAvailable !== false &&
    limit !== null &&
    Number.isFinite(Number(limit));

  const hasVerifiedSpent =
    spent !== null &&
    spent !== undefined &&
    Number.isFinite(Number(spent));

  const safeLimit = hasVerifiedLimit ? Number(limit) : 0;
  const safeSpent = hasVerifiedSpent ? Number(spent) : 0;

  const percent =
    hasVerifiedLimit && hasVerifiedSpent && safeLimit > 0
      ? Math.min((safeSpent / safeLimit) * 100, 100)
      : 0;

  const barColor =
    percent >= 90
      ? "bg-red-500"
      : percent >= 70
        ? "bg-amber-500"
        : "bg-green-500";

  const currency = budget.currency || "USD";

  return (
    <Card>
      <CardContent className="space-y-3 pt-5">
        <div className="flex items-center justify-between">
          <span className="font-medium">{budget.category}</span>

          <EditCategoryBudgetDrawer budget={budget}>
            <button
              type="button"
              aria-label={`Edit ${budget.category} budget`}
              className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Pencil className="h-4 w-4" />
            </button>
          </EditCategoryBudgetDrawer>
        </div>

        <div className="flex justify-between text-sm text-muted-foreground">
          <span>
            {hasVerifiedSpent
              ? `${formatCurrency(safeSpent, currency)} spent`
              : "Spending unavailable"}
          </span>

          <span>
            {hasVerifiedLimit
              ? formatCurrency(safeLimit, currency)
              : "Limit unavailable"}
          </span>
        </div>

        {!hasVerifiedLimit && (
          <p className="text-xs text-amber-700">
            Exchange rates could not be verified. Edit this limit
            to save it in {currency}.
          </p>
        )}

        {hasVerifiedLimit &&
          hasVerifiedSpent &&
          rollover > 0 && (
            <div className="text-xs font-medium text-green-600">
              {formatCurrency(rollover, currency)} rollover
            </div>
          )}

        {hasVerifiedLimit && hasVerifiedSpent && (
          <div className="h-2 w-full rounded bg-muted">
            <div
              className={`h-2 rounded transition-all ${barColor}`}
              style={{ width: `${percent}%` }}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
