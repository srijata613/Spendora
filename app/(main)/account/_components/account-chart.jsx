
"use client";

import { useState, useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { format, subDays, startOfDay, endOfDay } from "date-fns";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const DATE_RANGES = {
  "7D": { label: "Last 7 Days", days: 7 },
  "1M": { label: "Last Month", days: 30 },
  "3M": { label: "Last 3 Months", days: 90 },
  "6M": { label: "Last 6 Months", days: 180 },
  ALL: { label: "All Time", days: null },
};

function formatCurrency(amount, currency = "USD") {
  const numericAmount = Number(amount);

  if (!Number.isFinite(numericAmount)) {
    return "—";
  }

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(numericAmount);
  } catch {
    return `${currency} ${numericAmount.toFixed(2)}`;
  }
}

export function AccountChart({
  transactions = [],
  currency = "USD",
}) {
  const [dateRange, setDateRange] = useState("1M");

  const filteredData = useMemo(() => {
    const range = DATE_RANGES[dateRange] || DATE_RANGES["1M"];
    const now = new Date();

    const startDate = range.days
      ? startOfDay(subDays(now, range.days))
      : startOfDay(new Date(0));

    const filtered = transactions.filter((transaction) => {
      const transactionDate = new Date(transaction.date);

      return (
        !Number.isNaN(transactionDate.getTime()) &&
        transactionDate >= startDate &&
        transactionDate <= endOfDay(now)
      );
    });

    const grouped = filtered.reduce((acc, transaction) => {
      const transactionDate = new Date(transaction.date);
      const dateKey = format(transactionDate, "yyyy-MM-dd");
      const dateLabel = format(transactionDate, "MMM dd");

      if (!acc[dateKey]) {
        acc[dateKey] = {
          date: dateLabel,
          dateKey,
          income: 0,
          expense: 0,
        };
      }

      const amount = Number(transaction.amount);

      if (!Number.isFinite(amount)) {
        return acc;
      }

      if (transaction.type === "INCOME") {
        acc[dateKey].income += amount;
      } else if (transaction.type === "EXPENSE") {
        acc[dateKey].expense += amount;
      }

      return acc;
    }, {});

    return Object.values(grouped).sort((a, b) =>
      a.dateKey.localeCompare(b.dateKey)
    );
  }, [transactions, dateRange]);

  const totals = useMemo(() => {
    return filteredData.reduce(
      (acc, day) => ({
        income: acc.income + day.income,
        expense: acc.expense + day.expense,
      }),
      { income: 0, expense: 0 }
    );
  }, [filteredData]);

  const net = totals.income - totals.expense;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-7">
        <CardTitle className="text-base font-normal">
          Transaction Overview
        </CardTitle>

        <Select value={dateRange} onValueChange={setDateRange}>
          <SelectTrigger className="w-37.5">
            <SelectValue />
          </SelectTrigger>

          <SelectContent>
            {Object.entries(DATE_RANGES).map(([key, { label }]) => (
              <SelectItem key={key} value={key}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>

      <CardContent>
        {/* Summary */}
        <div className="mb-6 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
          <div className="text-center">
            <p className="text-muted-foreground">Total Income</p>

            <p className="text-lg font-bold text-green-500">
              {formatCurrency(totals.income, currency)}
            </p>
          </div>

          <div className="text-center">
            <p className="text-muted-foreground">Total Expenses</p>

            <p className="text-lg font-bold text-red-500">
              {formatCurrency(totals.expense, currency)}
            </p>
          </div>

          <div className="text-center">
            <p className="text-muted-foreground">Net</p>

            <p
              className={`text-lg font-bold ${
                net >= 0 ? "text-green-500" : "text-red-500"
              }`}
            >
              {formatCurrency(net, currency)}
            </p>
          </div>
        </div>

        {/* Chart */}
        <div className="h-87.5 w-full">
          {filteredData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              No transactions found for this date range.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={filteredData}
                margin={{
                  top: 10,
                  right: 10,
                  left: 10,
                  bottom: 0,
                }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                />

                <XAxis
                  dataKey="date"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />

                <YAxis
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value) =>
                    formatCurrency(value, currency)
                  }
                  width={85}
                />

                <Tooltip
                  formatter={(value, name) => [
                    formatCurrency(value, currency),
                    name,
                  ]}
                  contentStyle={{
                    backgroundColor: "hsl(var(--popover))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "var(--radius)",
                  }}
                />

                <Legend />

                <Bar
                  dataKey="income"
                  name="Income"
                  fill="#22c55e"
                  radius={[4, 4, 0, 0]}
                />

                <Bar
                  dataKey="expense"
                  name="Expense"
                  fill="#ef4444"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
