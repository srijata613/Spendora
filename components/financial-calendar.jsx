
"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  addMonths,
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
} from "lucide-react";

import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const eventTypes = [
  "BILL",
  "BILL_PAID",
  "INCOME",
  "EXPENSE",
  "RECURRING",
  "DEBT_DUE",
  "DEBT_PAYMENT",
  "LIABILITY_DUE",
  "SAVINGS_GOAL",
  "SAVINGS_CONTRIBUTION",
  "SAVINGS_PLAN",
];

const eventLabels = {
  BILL: "Bill due",
  BILL_PAID: "Bill paid",
  INCOME: "Income",
  EXPENSE: "Expense",
  RECURRING: "Recurring",
  DEBT_DUE: "Debt due",
  DEBT_PAYMENT: "Debt payment",
  LIABILITY_DUE: "Liability due",
  SAVINGS_GOAL: "Goal target",
  SAVINGS_CONTRIBUTION: "Savings contribution",
  SAVINGS_PLAN: "Planned savings",
};

function getEventColor(type) {
  if (
    type === "INCOME" ||
    type === "BILL_PAID" ||
    type === "DEBT_PAYMENT" ||
    type === "SAVINGS_CONTRIBUTION"
  ) {
    return "border-green-500/30 bg-green-500/5";
  }

  if (
    type === "EXPENSE" ||
    type === "BILL" ||
    type === "DEBT_DUE" ||
    type === "LIABILITY_DUE"
  ) {
    return "border-amber-500/30 bg-amber-500/5";
  }

  return "border-primary/20 bg-primary/5";
}

function formatEventAmount(event) {
  if (event.amount === null || !event.currency) {
    return null;
  }

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: event.currency,
      maximumFractionDigits: 2,
    }).format(event.amount);
  } catch {
    return `${event.amount} ${event.currency}`;
  }
}

export default function FinancialCalendar({
  monthKey,
  events = [],
}) {
  const router = useRouter();

  const [selectedDate, setSelectedDate] = useState(
    new Date(`${monthKey}-01T12:00:00`)
  );

  const [view, setView] = useState("MONTH");
  const [filter, setFilter] = useState("ALL");

  const month = useMemo(
    () => new Date(`${monthKey}-01T12:00:00`),
    [monthKey]
  );

  const eventDates = useMemo(
    () => events.map((event) => new Date(event.date)),
    [events]
  );

  const visibleEvents = useMemo(() => {
    let result = events;

    if (filter !== "ALL") {
      result = result.filter(
        (event) => event.type === filter
      );
    }

    if (view === "WEEK") {
      const weekStart = startOfWeek(selectedDate, {
        weekStartsOn: 1,
      });

      const weekEnd = endOfWeek(selectedDate, {
        weekStartsOn: 1,
      });

      result = result.filter((event) => {
        const date = new Date(event.date);

        return (
          date >= weekStart &&
          date <= weekEnd
        );
      });
    } else if (view === "DAY") {
      result = result.filter((event) =>
        isSameDay(
          new Date(event.date),
          selectedDate
        )
      );
    }

    return result;
  }, [events, filter, view, selectedDate]);

  const dayEvents = useMemo(
    () =>
      events.filter((event) =>
        isSameDay(
          new Date(event.date),
          selectedDate
        )
      ),
    [events, selectedDate]
  );

  function navigateMonth(direction) {
    const next = addMonths(month, direction);
    const key = format(next, "yyyy-MM");

    router.push(`/calendar?month=${key}`);
  }

  function changeView(nextView) {
    setView(nextView);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => navigateMonth(-1)}
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>

          <h2 className="min-w-36 text-center text-lg font-semibold">
            {format(month, "MMMM yyyy")}
          </h2>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => navigateMonth(1)}
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border p-1">
          {[
            ["MONTH", "Month"],
            ["WEEK", "Week"],
            ["AGENDA", "Agenda"],
            ["DAY", "Day"],
          ].map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={view === value ? "default" : "ghost"}
              onClick={() => changeView(value)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label
          htmlFor="calendar-filter"
          className="text-sm font-medium"
        >
          Filter activities
        </label>

        <select
          id="calendar-filter"
          value={filter}
          onChange={(event) =>
            setFilter(event.target.value)
          }
          className="h-9 min-w-48 rounded-lg border border-input bg-background px-3 text-sm"
        >
          <option value="ALL">All activities</option>

          {eventTypes.map((type) => (
            <option key={type} value={type}>
              {eventLabels[type]}
            </option>
          ))}
        </select>

        <p className="text-xs text-muted-foreground">
          {visibleEvents.length} activity
          {visibleEvents.length === 1 ? "" : "ies"}
        </p>
      </div>

      {view === "MONTH" && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Card>
            <CardContent className="flex justify-center p-2 sm:p-4">
              <Calendar
                mode="single"
                month={month}
                selected={selectedDate}
                onSelect={(date) =>
                  date && setSelectedDate(date)
                }
                onMonthChange={(date) =>
                  router.push(
                    `/calendar?month=${format(date, "yyyy-MM")}`
                  )
                }
                modifiers={{
                  hasEvents: eventDates,
                }}
                modifiersClassNames={{
                  hasEvents:
                    "font-bold underline decoration-primary decoration-2 underline-offset-4",
                }}
                className="w-full"
                classNames={{
                  day: "h-10 w-10",
                }}
              />
            </CardContent>
          </Card>

          <EventList
            title={format(selectedDate, "EEEE, d MMMM")}
            events={dayEvents.filter(
              (event) =>
                filter === "ALL" ||
                event.type === filter
            )}
          />
        </div>
      )}

      {view === "WEEK" && (
        <Card>
          <CardHeader>
            <CardTitle>
              Week of{" "}
              {format(
                startOfWeek(selectedDate, {
                  weekStartsOn: 1,
                }),
                "d MMM"
              )}
            </CardTitle>
          </CardHeader>

          <CardContent>
            <div className="grid gap-2 sm:grid-cols-7">
              {Array.from({ length: 7 }, (_, index) => {
                const date = addDays(
                  startOfWeek(selectedDate, {
                    weekStartsOn: 1,
                  }),
                  index
                );

                const count = events.filter((event) =>
                  isSameDay(
                    new Date(event.date),
                    date
                  )
                ).length;

                return (
                  <button
                    key={date.toISOString()}
                    type="button"
                    onClick={() => {
                      setSelectedDate(date);
                      setView("DAY");
                    }}
                    className={`rounded-lg border p-3 text-left ${
                      isSameDay(date, selectedDate)
                        ? "border-primary bg-primary/5"
                        : "hover:bg-muted"
                    }`}
                  >
                    <p className="text-xs text-muted-foreground">
                      {format(date, "EEE")}
                    </p>
                    <p className="mt-1 text-lg font-semibold">
                      {format(date, "d")}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {count} event{count === 1 ? "" : "s"}
                    </p>
                  </button>
                );
              })}
            </div>
          </CardContent>

          <CardContent>
            <EventList
              title="This week"
              events={visibleEvents}
            />
          </CardContent>
        </Card>
      )}

      {view === "DAY" && (
        <EventList
          title={format(selectedDate, "EEEE, d MMMM yyyy")}
          events={visibleEvents}
        />
      )}

      {view === "AGENDA" && (
        <EventList
          title={`${format(startOfMonth(month), "d MMM")} – ${format(endOfMonth(month), "d MMM yyyy")}`}
          events={visibleEvents}
        />
      )}

      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-green-500" />
          Completed
        </span>

        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          Due / expense
        </span>

        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-primary" />
          Planned / reminder
        </span>
      </div>
    </div>
  );
}

function EventList({ title, events }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>

      <CardContent className="space-y-3">
        {events.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            <CalendarDays className="mx-auto mb-2 h-7 w-7" />
            No activities for this selection.
          </div>
        ) : (
          events.map((event) => (
            <div
              key={event.id}
              className={`rounded-lg border p-3 ${getEventColor(event.type)}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">
                    {event.title}
                  </p>

                  <p className="mt-1 text-xs text-muted-foreground">
                    {event.description}
                  </p>

                  <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock3 className="h-3 w-3" />
                    {format(
                      new Date(event.date),
                      "EEE, d MMM · h:mm a"
                    )}
                  </p>
                </div>

                {formatEventAmount(event) && (
                  <p className="shrink-0 text-sm font-semibold">
                    {formatEventAmount(event)}
                  </p>
                )}
              </div>

              {event.href && (
                <Link
                  href={event.href}
                  className="mt-2 inline-block text-xs font-medium text-primary hover:underline"
                >
                  Open in Spendora
                </Link>
              )}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
