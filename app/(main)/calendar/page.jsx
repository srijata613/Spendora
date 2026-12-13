export const dynamic = "force-dynamic";

import { getFinancialCalendarEvents } from "@/actions/calendar";
import FinancialCalendar from "@/components/financial-calendar";

export const metadata = {
  title: "Financial Calendar",
};

function getMonthKey(value) {
  if (
    typeof value === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
  ) {
    return value;
  }

  const now = new Date();

  return `${now.getFullYear()}-${String(
    now.getMonth() + 1
  ).padStart(2, "0")}`;
}

export default async function CalendarPage({
  searchParams,
}) {
  const params = await searchParams;
  const monthKey = getMonthKey(params?.month);

  const [year, month] = monthKey.split("-").map(Number);

  const start = new Date(
    Date.UTC(year, month - 1, 1, 0, 0, 0)
  );

  const end = new Date(
    Date.UTC(year, month, 1, 0, 0, 0)
  );

  const events = await getFinancialCalendarEvents(
    start.toISOString(),
    end.toISOString()
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Financial Calendar
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Bills, recurring payments, transactions, debt schedules
          and savings milestones in one place.
        </p>
      </div>

      <FinancialCalendar
        key={monthKey}
        monthKey={monthKey}
        events={events}
      />
    </div>
  );
}