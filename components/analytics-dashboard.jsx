"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { formatCurrency } from "@/lib/currency-format";

const CATEGORY_COLORS = [
  "#8b5cf6",
  "#06b6d4",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#6366f1",
  "#ec4899",
  "#64748b",
];

function SummaryCard({
  title,
  value,
  currency,
  valueClassName = "",
}) {
  return (
    <Card>
      <CardContent className="pt-5">
        <p className="text-sm text-muted-foreground">
          {title}
        </p>

        <p
          className={`mt-2 text-xl font-semibold ${valueClassName}`}
        >
          {formatCurrency(value, currency)}
        </p>
      </CardContent>
    </Card>
  );
}

export default function AnalyticsDashboard({ data }) {
  const currency = data.currency || "USD";

  if (!data.conversionAvailable) {
    return (
      <Card>
        <CardContent className="py-8">
          <h2 className="font-semibold">
            Analytics temporarily unavailable
          </h2>

          <p className="mt-2 text-sm text-muted-foreground">
            {data.error}
          </p>
        </CardContent>
      </Card>
    );
  }

  const current = data.currentMonth;
  const forecast = data.forecast;

  return (
    <div className="space-y-6">
      {data.rateDate && (
        <p className="text-xs text-muted-foreground">
          Cross-currency values use reference rates dated{" "}
          {data.rateDate}. They are not historical transaction-date
          exchange rates.
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        <SummaryCard
          title="Current-month income"
          value={current.income}
          currency={currency}
          valueClassName="text-green-600"
        />

        <SummaryCard
          title="Current-month expenses"
          value={current.expenses}
          currency={currency}
          valueClassName="text-red-500"
        />

        <SummaryCard
          title="Current-month net"
          value={current.net}
          currency={currency}
          valueClassName={
            current.net < 0
              ? "text-red-500"
              : "text-green-600"
          }
        />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>
            Income and expenses · Last six months
          </CardTitle>
        </CardHeader>

        <CardContent>
          {data.months.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No completed transactions are available yet.
            </p>
          ) : (
            <div className="h-80 w-full">
              <ResponsiveContainer
                width="100%"
                height="100%"
              >
                <BarChart
                  data={data.months}
                  margin={{
                    top: 10,
                    right: 10,
                    left: 10,
                    bottom: 5,
                  }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                  />

                  <YAxis
                    tickLine={false}
                    axisLine={false}
                  />

                  <Tooltip
                    formatter={(value) =>
                      formatCurrency(
                        Number(value),
                        currency
                      )
                    }
                  />

                  <Legend />

                  <Bar
                    dataKey="income"
                    name="Income"
                    fill="#16a34a"
                    radius={[4, 4, 0, 0]}
                  />

                  <Bar
                    dataKey="expenses"
                    name="Expenses"
                    fill="#ef4444"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              Current-month spending by category
            </CardTitle>
          </CardHeader>

          <CardContent>
            {data.categoryBreakdown.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No completed expenses recorded this month.
              </p>
            ) : (
              <div className="h-70 w-full">
                <ResponsiveContainer
                  width="100%"
                  height="100%"
                >
                  <PieChart>
                    <Pie
                      data={data.categoryBreakdown}
                      dataKey="amount"
                      nameKey="category"
                      innerRadius={55}
                      outerRadius={95}
                      paddingAngle={3}
                    >
                      {data.categoryBreakdown.map(
                        (item, index) => (
                          <Cell
                            key={item.category}
                            fill={
                              CATEGORY_COLORS[
                                index % CATEGORY_COLORS.length
                              ]
                            }
                          />
                        )
                      )}
                    </Pie>

                    <Tooltip
                      formatter={(value) =>
                        formatCurrency(
                          Number(value),
                          currency
                        )
                      }
                    />

                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              Three-month baseline forecast
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-4">
            {!forecast.available ? (
              <p className="text-sm text-muted-foreground">
                Not enough completed transaction history to
                calculate a baseline forecast.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-muted-foreground">
                      Average monthly income
                    </p>

                    <p className="mt-1 font-semibold text-green-600">
                      {formatCurrency(
                        forecast.averageIncome,
                        currency
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-muted-foreground">
                      Average monthly expenses
                    </p>

                    <p className="mt-1 font-semibold text-red-500">
                      {formatCurrency(
                        forecast.averageExpenses,
                        currency
                      )}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg bg-muted/50 p-3">
                  <p className="text-xs text-muted-foreground">
                    Average monthly net
                  </p>

                  <p
                    className={`mt-1 text-lg font-semibold ${
                      forecast.averageNet < 0
                        ? "text-red-500"
                        : "text-green-600"
                    }`}
                  >
                    {formatCurrency(
                      forecast.averageNet,
                      currency
                    )}
                  </p>
                </div>

                <div className="space-y-2">
                  {forecast.months.map((month) => (
                    <div
                      key={month.key}
                      className="flex items-center justify-between gap-3 border-b pb-2 text-sm last:border-0"
                    >
                      <span>{month.label}</span>

                      <span className="font-medium">
                        {formatCurrency(
                          month.net,
                          currency
                        )}
                      </span>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-muted-foreground">
                  This is a simple historical-average estimate
                  based on the three completed calendar months
                  before the current month. It is not a
                  guarantee or a prediction of future income
                  or expenses.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}