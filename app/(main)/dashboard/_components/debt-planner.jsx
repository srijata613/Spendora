
"use client";

import { deleteDebt } from "@/actions/debt";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import CreateDebtDrawer from "@/components/create-debt-drawer";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/currency-format";

export default function DebtPlanner({
  debts = [],
  currency = "USD",
}) {
  const router = useRouter();

  const allDebtsUseBaseCurrency = debts.every(
    (debt) => (debt.currency || currency) === currency
  );

  const totalDebt = allDebtsUseBaseCurrency
    ? debts.reduce(
        (sum, debt) => sum + Number(debt.balance),
        0
      )
    : null;

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this debt record?")) return;

    const result = await deleteDebt(id);

    if (!result?.success) {
      toast.error(result?.message || "Could not delete debt.");
      return;
    }

    toast.success("Debt deleted.");
    router.refresh();
  };

  return (
    <div className="rounded-xl border bg-card p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">
          Debt Paydown Planner
        </h2>

        <CreateDebtDrawer currency={currency}>
          <Button variant="outline" size="sm">
            + Add Debt
          </Button>
        </CreateDebtDrawer>
      </div>

      {!debts.length ? (
        <div className="text-sm text-muted-foreground">
          No debts added yet.
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {debts.map((debt) => (
              <div
                key={debt.id}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium">{debt.name}</p>

                  <p className="text-xs text-muted-foreground">
                    {debt.interestRate}% interest · Minimum payment{" "}
                    {formatCurrency(
                      debt.minimumPayment,
                      debt.currency
                    )}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <span className="font-medium">
                    {formatCurrency(
                      debt.balance,
                      debt.currency
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleDelete(debt.id)}
                    className="text-xs text-red-500 hover:underline"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 flex justify-between border-t pt-4 font-semibold">
            <span>Total Debt</span>

            <span className="text-red-500">
              {totalDebt === null
                ? "Mixed-currency total unavailable"
                : formatCurrency(totalDebt, currency)}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
