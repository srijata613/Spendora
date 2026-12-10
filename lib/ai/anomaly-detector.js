
import { formatCurrency } from "@/lib/currency-format";

const RECENT_WINDOW_DAYS = 30;
const BASELINE_WINDOW_DAYS = 180;
const MINIMUM_BASELINE_TRANSACTIONS = 4;
const ANOMALY_MULTIPLIER = 2.5;

function median(values) {
  if (!values.length) return null;

  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

export function detectSpendingAnomalies(
  transactions = [],
  currency = "USD",
  now = new Date()
) {
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - RECENT_WINDOW_DAYS);

  const baselineStart = new Date(cutoff);
  baselineStart.setDate(
    baselineStart.getDate() - BASELINE_WINDOW_DAYS
  );

  const baselineByCategory = new Map();
  const recentExpenses = [];

  for (const transaction of transactions) {
    if (
      transaction.type !== "EXPENSE" ||
      transaction.status !== "COMPLETED"
    ) {
      continue;
    }

    const amount = Number(transaction.normalizedAmount);
    const date = new Date(transaction.date);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      Number.isNaN(date.getTime())
    ) {
      continue;
    }

    const category = String(
      transaction.category || "Other"
    );

    if (date >= cutoff && date <= now) {
      recentExpenses.push({ category, amount, date });
    } else if (date >= baselineStart && date < cutoff) {
      const values =
        baselineByCategory.get(category) || [];

      values.push(amount);
      baselineByCategory.set(category, values);
    }
  }

  const anomalies = [];

  for (const transaction of recentExpenses) {
    const baseline =
      baselineByCategory.get(transaction.category) || [];

    if (baseline.length < MINIMUM_BASELINE_TRANSACTIONS) {
      continue;
    }

    const typicalAmount = median(baseline);

    if (
      !typicalAmount ||
      transaction.amount <= typicalAmount * ANOMALY_MULTIPLIER
    ) {
      continue;
    }

    anomalies.push({
      category: transaction.category,
      amount: transaction.amount,
      date: transaction.date,
      message:
        `Unusual ${transaction.category} expense: ${formatCurrency(transaction.amount, currency)}`,
    });
  }

  return anomalies
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)
    .map((anomaly) => anomaly.message);
}
