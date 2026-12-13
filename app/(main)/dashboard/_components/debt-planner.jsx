"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  deleteDebt,
  updateDebtRepaymentPlan,
} from "@/actions/debt";
import CreateDebtDrawer from "@/components/create-debt-drawer";
import DebtPaymentDrawer from "@/components/debt-payment-drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/currency-format";
import { calculateDebtPayoff } from "@/lib/debt-payoff";

export default function DebtPlanner({
  debts = [],
  currency = "USD",
  plan,
  conversionAvailable = true,
}) {
  const router = useRouter();

  const [strategy, setStrategy] = useState(
    plan?.strategy || "AVALANCHE"
  );

  const [extraMonthlyPayment, setExtraMonthlyPayment] =
    useState(
      plan?.extraMonthlyPayment == null
        ? ""
        : String(plan.extraMonthlyPayment)
    );

  const [savingPlan, setSavingPlan] = useState(false);

  const totalDebt = conversionAvailable
    ? debts.reduce(
        (sum, debt) => sum + Number(debt.balance || 0),
        0
      )
    : null;

  const projection = useMemo(() => {
    if (!conversionAvailable || debts.length === 0) {
      return null;
    }

    return calculateDebtPayoff({
      debts,
      strategy,
      extraMonthlyPayment:
        Number(extraMonthlyPayment) || 0,
    });
  }, [
    debts,
    strategy,
    extraMonthlyPayment,
    conversionAvailable,
  ]);

  async function handleSavePlan() {
    if (savingPlan) return;

    const amount = Number(extraMonthlyPayment);

    if (
      !Number.isFinite(amount) ||
      amount < 0 ||
      amount > 9_999_999_999.99
    ) {
      toast.error("Enter a valid extra monthly payment.");
      return;
    }

    setSavingPlan(true);

    try {
      const result = await updateDebtRepaymentPlan({
        strategy,
        extraMonthlyPayment: amount,
      });

      if (!result?.success) {
        throw new Error(
          "Could not save the repayment plan."
        );
      }

      toast.success("Repayment plan saved.");
      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not save repayment plan."
      );
    } finally {
      setSavingPlan(false);
    }
  }

  async function handleDelete(debt) {
    const confirmed = window.confirm(
      `Delete "${debt.name}" and its payment history?`
    );

    if (!confirmed) return;

    const result = await deleteDebt(debt.id);

    if (!result?.success) {
      toast.error(
        result?.message || "Could not delete debt."
      );
      return;
    }

    toast.success("Debt deleted.");
    router.refresh();
  }

  function formatMonth(value) {
    if (!value) return "Not available";

    // Use a stable ISO month representation to avoid
    // server/client locale differences during hydration.
    return String(value).slice(0, 7);
  }

  return (
    <section className="space-y-5 rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            Debt Repayment Planner
          </h2>

          <p className="text-sm text-muted-foreground">
            Plan repayments and track your outstanding balances.
          </p>
        </div>

        <CreateDebtDrawer currency={currency}>
          <Button variant="outline" size="sm">
            + Add Debt
          </Button>
        </CreateDebtDrawer>
      </div>

      {debts.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No debts added yet. Add a debt to start building
          a repayment plan.
        </p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border p-4">
              <p className="text-xs text-muted-foreground">
                Total outstanding debt
              </p>

              <p className="mt-1 text-xl font-semibold text-red-500">
                {totalDebt === null
                  ? "Unavailable"
                  : formatCurrency(totalDebt, currency)}
              </p>
            </div>

            <div className="rounded-lg border p-4">
              <p className="text-xs text-muted-foreground">
                Number of active debts
              </p>

              <p className="mt-1 text-xl font-semibold">
                {debts.filter(
                  (debt) => Number(debt.balance) > 0
                ).length}
              </p>
            </div>
          </div>

          {!conversionAvailable && (
            <p className="rounded-lg border border-amber-300 p-3 text-sm text-amber-800">
              Exchange rates could not be verified. Debt
              balances remain visible in their original
              currencies, but a combined repayment projection
              is unavailable.
            </p>
          )}

          <div className="space-y-3 rounded-lg border p-4">
            <div>
              <h3 className="font-semibold">
                Repayment strategy
              </h3>

              <p className="text-xs text-muted-foreground">
                Choose which debt receives extra payments first.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="debt-strategy"
                  className="text-sm font-medium"
                >
                  Strategy
                </label>

                <select
                  id="debt-strategy"
                  value={strategy}
                  onChange={(event) =>
                    setStrategy(event.target.value)
                  }
                  disabled={!conversionAvailable}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="AVALANCHE">
                    Avalanche · Highest interest first
                  </option>

                  <option value="SNOWBALL">
                    Snowball · Smallest balance first
                  </option>
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="debt-extra-payment"
                  className="text-sm font-medium"
                >
                  Extra monthly payment ({currency})
                </label>

                <Input
                  id="debt-extra-payment"
                  type="number"
                  min="0"
                  max="9999999999.99"
                  step="0.01"
                  value={extraMonthlyPayment}
                  onChange={(event) =>
                    setExtraMonthlyPayment(event.target.value)
                  }
                  disabled={!conversionAvailable}
                  placeholder="0.00"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Minimum payments are applied first. The extra
                amount is directed according to your strategy.
              </p>

              <Button
                type="button"
                size="sm"
                onClick={handleSavePlan}
                disabled={
                  savingPlan || !conversionAvailable
                }
              >
                {savingPlan
                  ? "Saving..."
                  : "Save Plan"}
              </Button>
            </div>
          </div>

          {conversionAvailable && projection && (
            <div className="space-y-3 rounded-lg border p-4">
              <h3 className="font-semibold">
                Estimated payoff
              </h3>

              {!projection.available ? (
                <p className="text-sm text-muted-foreground">
                  {projection.reason}
                </p>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <p className="text-xs text-muted-foreground">
                        Estimated duration
                      </p>

                      <p className="text-lg font-semibold">
                        {projection.paidOff
                          ? `${projection.months} months`
                          : "Beyond projection"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-muted-foreground">
                        Projected interest
                      </p>

                      <p className="text-lg font-semibold">
                        {formatCurrency(
                          projection.totalInterest,
                          currency
                        )}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-muted-foreground">
                        Projected payoff month
                      </p>

                      <p className="text-lg font-semibold">
                        {projection.paidOff
                          ? formatMonth(
                              projection.projectedPayoffDate
                            )
                          : "Not reached"}
                      </p>
                    </div>
                  </div>

                  {!projection.paidOff && (
                    <p className="text-xs text-amber-700">
                      {projection.reason}
                    </p>
                  )}

                  <p className="text-xs text-muted-foreground">
                    Estimates assume the interest rates and
                    minimum payments stay unchanged. Fees,
                    variable-rate changes and lender-specific
                    payment rules are not included.
                  </p>

                  {projection.schedule.length > 0 && (
                    <div className="space-y-2 border-t pt-3">
                      <p className="text-sm font-medium">
                        First projected payments
                      </p>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="text-muted-foreground">
                            <tr>
                              <th className="py-2 pr-3">
                                Month
                              </th>
                              <th className="py-2 pr-3">
                                Payment
                              </th>
                              <th className="py-2 pr-3">
                                Interest
                              </th>
                              <th className="py-2 text-right">
                                Remaining
                              </th>
                            </tr>
                          </thead>

                          <tbody>
                            {projection.schedule
                              .slice(0, 6)
                              .map((item) => (
                                <tr
                                  key={item.month}
                                  className="border-t"
                                >
                                  <td className="py-2 pr-3">
                                    {formatMonth(item.date)}
                                  </td>

                                  <td className="py-2 pr-3">
                                    {formatCurrency(
                                      item.payment,
                                      currency
                                    )}
                                  </td>

                                  <td className="py-2 pr-3">
                                    {formatCurrency(
                                      item.interest,
                                      currency
                                    )}
                                  </td>

                                  <td className="py-2 text-right font-medium">
                                    {formatCurrency(
                                      item.endingBalance,
                                      currency
                                    )}
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <div className="space-y-3">
            <h3 className="font-semibold">
              Your debts
            </h3>

            {debts.map((debt) => {
              const displayCurrency =
                debt.currency || currency;

              return (
                <div
                  key={debt.id}
                  className="space-y-3 rounded-lg border p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {debt.name}
                      </p>

                      <p className="mt-1 text-xs text-muted-foreground">
                        {debt.interestRate}% APR · Minimum{" "}
                        {formatCurrency(
                          debt.minimumPayment,
                          displayCurrency
                        )}
                      </p>
                    </div>

                    <p className="font-semibold text-red-500">
                      {formatCurrency(
                        debt.balance,
                        displayCurrency
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {Number(debt.originalBalance) > 0 && (
                      <DebtPaymentDrawer debt={debt}>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                        >
                          Record Payment
                        </Button>
                      </DebtPaymentDrawer>
                    )}

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-red-500 hover:text-red-600"
                      onClick={() => handleDelete(debt)}
                    >
                      Delete
                    </Button>
                  </div>

                  {debt.payments?.length > 0 && (
                    <div className="space-y-1 border-t pt-3">
                      <p className="text-xs font-medium text-muted-foreground">
                        Recent payments
                      </p>

                      {debt.payments.slice(0, 3).map((payment) => (
                        <div
                          key={payment.id}
                          className="flex justify-between gap-3 text-xs"
                        >
                          <span className="text-muted-foreground">
                            {new Date(payment.paidAt).toISOString().slice(0, 10)}
                            {payment.note
                              ? ` · ${payment.note}`
                              : ""}
                          </span>

                          <span className="font-medium">
                            {formatCurrency(
                              payment.amount,
                              debt.originalCurrency ||
                                displayCurrency
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}