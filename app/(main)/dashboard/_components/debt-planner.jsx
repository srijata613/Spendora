
"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  deleteDebt,
  updateDebtRepaymentPlan,
} from "@/actions/debt";
import CreateDebtDrawer from "@/components/create-debt-drawer";
import EditDebtDrawer from "@/components/edit-debt-drawer";
import DebtPaymentDrawer from "@/components/debt-payment-drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/currency-format";
import { calculateDebtPayoff } from "@/lib/debt-payoff";
import { Pencil, Trash2 } from "lucide-react";

function formatMonth(value) {
  if (!value) return "Not reached";

  const key = String(value).slice(0, 7);
  const [year, month] = key.split("-").map(Number);

  const names = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    return "Not available";
  }

  return `${names[month - 1]} ${year}`;
}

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
  const [deletingId, setDeletingId] = useState(null);

  const totalDebt = conversionAvailable
    ? debts.reduce(
        (sum, debt) => sum + Number(debt.balance || 0),
        0
      )
    : null;

  const extraAmount = Number(extraMonthlyPayment) || 0;

  const projection = useMemo(() => {
    if (!conversionAvailable || debts.length === 0) {
      return null;
    }

    return calculateDebtPayoff({
      debts,
      strategy,
      extraMonthlyPayment: extraAmount,
    });
  }, [
    debts,
    strategy,
    extraAmount,
    conversionAvailable,
  ]);

  const alternativeStrategy =
    strategy === "AVALANCHE"
      ? "SNOWBALL"
      : "AVALANCHE";

  const alternativeProjection = useMemo(() => {
    if (!conversionAvailable || debts.length === 0) {
      return null;
    }

    return calculateDebtPayoff({
      debts,
      strategy: alternativeStrategy,
      extraMonthlyPayment: extraAmount,
    });
  }, [
    debts,
    alternativeStrategy,
    extraAmount,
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
          result?.message || "Could not save the repayment plan."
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
      `Delete "${debt.name}" and its repayment history? This cannot be undone.`
    );

    if (!confirmed || deletingId) return;

    setDeletingId(debt.id);

    try {
      const result = await deleteDebt(debt.id);

      if (!result?.success) {
        throw new Error(
          result?.message || "Could not delete debt."
        );
      }

      toast.success("Debt and its repayment history deleted.");
      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not delete debt."
      );
    } finally {
      setDeletingId(null);
    }
  }

  const comparisonAvailable =
    projection?.available &&
    alternativeProjection?.available &&
    projection.paidOff &&
    alternativeProjection.paidOff;

  const interestDifference = comparisonAvailable
    ? Math.abs(
        projection.totalInterest -
        alternativeProjection.totalInterest
      )
    : 0;

  const lowerInterestStrategy =
    comparisonAvailable
      ? projection.totalInterest <=
        alternativeProjection.totalInterest
        ? strategy
        : alternativeStrategy
      : null;

  return (
    <section className="space-y-5 rounded-xl border bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            Debt Repayment Planner
          </h2>

          <p className="text-sm text-muted-foreground">
            Plan repayments, compare strategies and track
            your outstanding balances.
          </p>
        </div>

        <CreateDebtDrawer currency={currency}>
          <Button variant="outline" size="sm">
            Add Debt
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
                Active debts
              </p>

              <p className="mt-1 text-xl font-semibold">
                {
                  debts.filter(
                    (debt) => Number(debt.balance) > 0
                  ).length
                }
              </p>
            </div>
          </div>

          {!conversionAvailable && (
            <p className="rounded-lg border border-amber-300 p-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              Exchange rates could not be verified. Debt
              balances remain visible in their original
              currencies, but combined repayment projections
              are unavailable.
            </p>
          )}

          <div className="space-y-3 rounded-lg border p-4">
            <div>
              <h3 className="font-semibold">
                Repayment strategy
              </h3>

              <p className="text-xs text-muted-foreground">
                Minimum payments are applied first. Extra
                money and freed minimum payments go to the
                highest-priority remaining debt.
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
                This is a projection setting. It does not
                automatically send payments to lenders.
              </p>

              <Button
                type="button"
                size="sm"
                onClick={handleSavePlan}
                disabled={
                  savingPlan || !conversionAvailable
                }
              >
                {savingPlan ? "Saving..." : "Save Plan"}
              </Button>
            </div>
          </div>

          {conversionAvailable && projection && (
            <div className="space-y-4 rounded-lg border p-4">
              <h3 className="font-semibold">
                Estimated payoff
              </h3>

              {!projection.available ? (
                <p className="text-sm text-amber-700">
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
                          ? `${projection.months} ${
                              projection.months === 1
                                ? "month"
                                : "months"
                            }`
                          : "Not reached"}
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
                        Debt-free month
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

                  {comparisonAvailable && (
                    <div className="rounded-lg bg-muted/50 p-3">
                      <p className="text-sm font-medium">
                        Snowball vs Avalanche
                      </p>

                      <p className="mt-1 text-sm text-muted-foreground">
                        Based on your current balances and
                        payment settings,{" "}
                        <strong>{lowerInterestStrategy}</strong>{" "}
                        has the lower projected interest cost
                        by{" "}
                        <strong>
                          {formatCurrency(
                            interestDifference,
                            currency
                          )}
                        </strong>
                        .
                      </p>

                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div>
                          <p className="text-xs text-muted-foreground">
                            {strategy} interest
                          </p>

                          <p className="font-semibold">
                            {formatCurrency(
                              projection.totalInterest,
                              currency
                            )}
                          </p>

                          <p className="text-xs text-muted-foreground">
                            {projection.months} months
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-muted-foreground">
                            {alternativeStrategy} interest
                          </p>

                          <p className="font-semibold">
                            {formatCurrency(
                              alternativeProjection.totalInterest,
                              currency
                            )}
                          </p>

                          <p className="text-xs text-muted-foreground">
                            {alternativeProjection.months} months
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {projection.debts?.length > 0 && (
                    <div className="space-y-2 border-t pt-3">
                      <p className="text-sm font-medium">
                        Projected payoff order
                      </p>

                      <div className="space-y-2">
                        {projection.debts.map(
                          (item, index) => (
                            <div
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                                  {index + 1}
                                </span>

                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium">
                                    {item.name}
                                  </p>

                                  <p className="text-xs text-muted-foreground">
                                    {item.payoffMonth === 0
                                      ? "Already paid"
                                      : item.payoffMonth
                                        ? `Paid off in month ${item.payoffMonth}`
                                        : "Not paid within projection"}
                                  </p>
                                </div>
                              </div>

                              <p className="text-sm font-medium">
                                {item.payoffMonth !== null
                                  ? "Paid off"
                                  : formatCurrency(
                                      item.remainingBalance,
                                      currency
                                    )}
                              </p>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  )}

                  {projection.schedule?.length > 0 && (
                    <div className="space-y-2 border-t pt-3">
                      <p className="text-sm font-medium">
                        First projected payments
                      </p>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="text-muted-foreground">
                            <tr>
                              <th className="py-2 pr-3">Month</th>
                              <th className="py-2 pr-3">Payment</th>
                              <th className="py-2 pr-3">Interest</th>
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

              <p className="text-xs text-muted-foreground">
                Estimates assume fixed APRs and minimum
                payments, monthly interest accrual and no
                additional fees. They are not lender
                statements or automatic payment instructions.
              </p>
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
                        {debt.paymentDueDay
                          ? ` · Due day ${debt.paymentDueDay}`
                          : ""}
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
                    <EditDebtDrawer debt={debt}>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                      >
                        <Pencil className="mr-1 h-3.5 w-3.5" />
                        Edit
                      </Button>
                    </EditDebtDrawer>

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
                      disabled={deletingId === debt.id}
                      onClick={() => handleDelete(debt)}
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                      {deletingId === debt.id
                        ? "Deleting..."
                        : "Delete"}
                    </Button>
                  </div>

                  {debt.payments?.length > 0 && (
                    <div className="space-y-2 border-t pt-3">
                      <p className="text-xs font-medium text-muted-foreground">
                        Recent payments
                      </p>

                      {debt.payments.slice(0, 3).map(
                        (payment) => (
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
                        )
                      )}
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
