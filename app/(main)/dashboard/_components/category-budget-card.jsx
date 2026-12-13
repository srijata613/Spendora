"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Pencil, Trash2 } from "lucide-react";
import EditCategoryBudgetDrawer from "@/components/edit-category-budget-drawer";
import {
  deleteCategoryBudget,
  updateCategoryBudgetRollover,
} from "@/actions/category-budget";
import { formatCurrency } from "@/lib/currency-format";

export default function CategoryBudgetCard({
  budget,
  spent,
  limit,
  rolloverAmount = 0,
}) {
  const router = useRouter();

  const [rolloverEnabled, setRolloverEnabled] = useState(
    budget.rollover !== false
  );

  const [rolloverSaving, setRolloverSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const hasVerifiedLimit =
    budget.conversionAvailable !== false &&
    limit !== null &&
    Number.isFinite(Number(limit));

  const hasVerifiedSpent =
    spent !== null &&
    spent !== undefined &&
    Number.isFinite(Number(spent));

  const safeLimit = hasVerifiedLimit
    ? Number(limit)
    : 0;

  const safeSpent = hasVerifiedSpent
    ? Number(spent)
    : 0;

  const percentage =
    hasVerifiedLimit &&
    hasVerifiedSpent &&
    safeLimit > 0
      ? (safeSpent / safeLimit) * 100
      : 0;

  const barPercentage = Math.min(
    Math.max(percentage, 0),
    100
  );

  const isOverspent =
    hasVerifiedLimit &&
    hasVerifiedSpent &&
    safeSpent > safeLimit;

  const barColor = isOverspent
    ? "bg-red-500"
    : percentage >= 80
      ? "bg-amber-500"
      : "bg-green-500";

  const currency = budget.currency || "USD";

  async function handleRolloverChange(nextValue) {
    if (rolloverSaving) return;

    setRolloverSaving(true);

    try {
      const result = await updateCategoryBudgetRollover(
        budget.id,
        nextValue
      );

      if (!result?.success) {
        throw new Error("Could not update rollover setting.");
      }

      setRolloverEnabled(nextValue);
      toast.success(
        nextValue
          ? "Budget rollover enabled."
          : "Budget rollover disabled."
      );

      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not update rollover."
      );
    } finally {
      setRolloverSaving(false);
    }
  }

  async function handleDelete() {
    const confirmed = window.confirm(
      `Delete the ${budget.category} budget? This will not delete any transactions.`
    );

    if (!confirmed || deleting) return;

    setDeleting(true);

    try {
      await deleteCategoryBudget(budget.id);

      toast.success("Category budget deleted.");
      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not delete category budget."
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-3 pt-5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium">
            {budget.category}
          </span>

          <EditCategoryBudgetDrawer
            budget={budget}
            disabled={!hasVerifiedLimit}
          >
            <button
              type="button"
              aria-label={`Edit ${budget.category} budget`}
              disabled={!hasVerifiedLimit}
              className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Pencil className="h-4 w-4" />
            </button>
          </EditCategoryBudgetDrawer>
        </div>

        <div className="flex justify-between gap-3 text-sm text-muted-foreground">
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
            Exchange rates could not be verified. Editing is
            paused to avoid saving a converted amount incorrectly.
          </p>
        )}

        {hasVerifiedLimit &&
          hasVerifiedSpent &&
          rolloverAmount > 0 && (
            <p className="text-xs font-medium text-green-600">
              {formatCurrency(rolloverAmount, currency)}{" "}
              carried forward from last month
            </p>
          )}

        {hasVerifiedLimit && hasVerifiedSpent && (
          <>
            <div
              className="h-2 w-full overflow-hidden rounded bg-muted"
              role="progressbar"
              aria-label={`${budget.category} budget usage`}
              aria-valuenow={barPercentage}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className={`h-2 rounded transition-all ${barColor}`}
                style={{
                  width: `${barPercentage}%`,
                }}
              />
            </div>

            {isOverspent ? (
              <p className="text-xs font-medium text-red-500">
                Over budget by{" "}
                {formatCurrency(
                  safeSpent - safeLimit,
                  currency
                )}{" "}
                ({percentage.toFixed(1)}% used)
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                {formatCurrency(
                  safeLimit - safeSpent,
                  currency
                )}{" "}
                remaining
              </p>
            )}
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Switch
              checked={rolloverEnabled}
              onCheckedChange={handleRolloverChange}
              disabled={rolloverSaving}
              size="sm"
              aria-label={`Enable rollover for ${budget.category}`}
            />
            Carry unused budget forward
          </label>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-red-500 hover:text-red-600"
            onClick={handleDelete}
            disabled={deleting}
          >
            <Trash2 className="mr-1 h-3.5 w-3.5" />
            {deleting ? "Deleting..." : "Delete"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}