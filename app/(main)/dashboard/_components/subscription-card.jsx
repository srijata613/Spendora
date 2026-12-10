
import { formatCurrency } from "@/lib/currency-format";

export function SubscriptionCard({
  subscriptions = [],
  total,
  currency = "USD",
  conversionAvailable = true,
}) {
  if (!subscriptions.length) return null;

  return (
    <div className="rounded-xl border bg-card p-6">
      <h2 className="mb-4 text-lg font-semibold">
        Active Recurring Expenses ({subscriptions.length})
      </h2>

      <div className="space-y-3">
        {subscriptions.map((subscription) => (
          <div
            key={subscription.id}
            className="flex justify-between gap-3 text-sm"
          >
            <span>{subscription.name}</span>

            <span className="text-right text-muted-foreground">
              {subscription.monthlyCost === null
                ? `${formatCurrency(
                    subscription.sourceMonthlyCost,
                    subscription.sourceCurrency
                  )} / month`
                : `${formatCurrency(
                    subscription.monthlyCost,
                    currency
                  )} / month`}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-4 flex justify-between border-t pt-4 font-semibold">
        <span>Estimated Monthly Total</span>

        {conversionAvailable &&
        Number.isFinite(Number(total)) ? (
          <span className="text-red-500">
            {formatCurrency(total, currency)}
          </span>
        ) : (
          <span className="text-xs font-normal text-muted-foreground">
            Cross-currency total unavailable
          </span>
        )}
      </div>

      <p className="mt-2 text-xs text-muted-foreground">
        These are recurring expense transactions, not a separately
        managed subscription register.
      </p>
    </div>
  );
}
