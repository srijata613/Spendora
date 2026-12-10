
const SUPPORTED_INTERVALS = new Set([
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "YEARLY",
]);

export function addRecurringInterval(dateValue, interval) {
  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    throw new Error("Invalid recurring date.");
  }

  if (!SUPPORTED_INTERVALS.has(interval)) {
    throw new Error(`Unsupported recurring interval: ${interval}`);
  }

  if (interval === "DAILY") {
    date.setUTCDate(date.getUTCDate() + 1);
    return date;
  }

  if (interval === "WEEKLY") {
    date.setUTCDate(date.getUTCDate() + 7);
    return date;
  }

  const originalDay = date.getUTCDate();
  const originalMonth = date.getUTCMonth();

  date.setUTCDate(1);

  if (interval === "MONTHLY") {
    date.setUTCMonth(date.getUTCMonth() + 1);
  } else {
    date.setUTCFullYear(date.getUTCFullYear() + 1);
    date.setUTCMonth(originalMonth);
  }

  const lastDayOfTargetMonth = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth() + 1,
      0
    )
  ).getUTCDate();

  date.setUTCDate(
    Math.min(originalDay, lastDayOfTargetMonth)
  );

  return date;
}
