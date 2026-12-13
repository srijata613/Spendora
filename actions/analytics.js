"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import {
  convertAmount,
  getExchangeRatesToBase,
} from "@/lib/currency";

function monthKey(date) {
  return `${date.getFullYear()}-${String(
    date.getMonth() + 1
  ).padStart(2, "0")}`;
}

function monthLabel(date) {
  return date.toLocaleDateString("en-US", {
    month: "short",
    year: "2-digit",
  });
}

export async function getAnalyticsOverview() {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const user = await db.user.findUnique({
    where: { clerkUserId: userId },
    select: {
      id: true,
      baseCurrency: true,
    },
  });

  if (!user) {
    throw new Error("User not found");
  }

  const baseCurrency = user.baseCurrency || "USD";
  const now = new Date();

  const currentMonthStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    1
  );

  const nextMonthStart = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    1
  );

  const historyStart = new Date(
    now.getFullYear(),
    now.getMonth() - 5,
    1
  );

  const forecastStart = new Date(
    now.getFullYear(),
    now.getMonth() - 3,
    1
  );

  const transactions = await db.transaction.findMany({
    where: {
      userId: user.id,
      status: "COMPLETED",
      date: {
        gte: historyStart,
        lt: nextMonthStart,
      },
    },
    include: {
      account: {
        select: {
          currency: true,
        },
      },
    },
    orderBy: {
      date: "asc",
    },
  });

  try {
    const rateSet = await getExchangeRatesToBase(
      baseCurrency,
      transactions.map(
        (transaction) =>
          transaction.account?.currency || baseCurrency
      )
    );

    const months = [];

    for (let offset = 5; offset >= 0; offset -= 1) {
      const date = new Date(
        now.getFullYear(),
        now.getMonth() - offset,
        1
      );

      months.push({
        key: monthKey(date),
        label: monthLabel(date),
        income: 0,
        expenses: 0,
        net: 0,
      });
    }

    const monthlyByKey = new Map(
      months.map((month) => [month.key, month])
    );

    const categories = new Map();

    let currentIncome = 0;
    let currentExpenses = 0;

    let forecastIncome = 0;
    let forecastExpenses = 0;
    let forecastTransactionCount = 0;

    for (const transaction of transactions) {
      const transactionDate = new Date(transaction.date);

      if (Number.isNaN(transactionDate.getTime())) {
        continue;
      }

      const sourceCurrency =
        transaction.account?.currency || baseCurrency;

      const amount = convertAmount(
        Number(transaction.amount),
        sourceCurrency,
        baseCurrency,
        rateSet
      );

      const key = monthKey(transactionDate);
      const month = monthlyByKey.get(key);

      if (!month) continue;

      if (transaction.type === "INCOME") {
        month.income += amount;
      } else if (transaction.type === "EXPENSE") {
        month.expenses += amount;
      }

      const isCurrentMonth =
        transactionDate >= currentMonthStart &&
        transactionDate < nextMonthStart;

      const isForecastBaseline =
        transactionDate >= forecastStart &&
        transactionDate < currentMonthStart;

      if (isCurrentMonth) {
        if (transaction.type === "INCOME") {
          currentIncome += amount;
        }

        if (transaction.type === "EXPENSE") {
          currentExpenses += amount;

          categories.set(
            transaction.category || "Other",
            (categories.get(
              transaction.category || "Other"
            ) || 0) + amount
          );
        }
      }

      if (isForecastBaseline) {
        forecastTransactionCount += 1;

        if (transaction.type === "INCOME") {
          forecastIncome += amount;
        }

        if (transaction.type === "EXPENSE") {
          forecastExpenses += amount;
        }
      }
    }

    for (const month of months) {
      month.income = Number(month.income.toFixed(2));
      month.expenses = Number(month.expenses.toFixed(2));
      month.net = Number(
        (month.income - month.expenses).toFixed(2)
      );
    }

    const categoryBreakdown = [...categories.entries()]
      .map(([category, amount]) => ({
        category,
        amount: Number(amount.toFixed(2)),
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 8);

    const hasForecastData =
      forecastTransactionCount > 0;

    const averageIncome = hasForecastData
      ? Number((forecastIncome / 3).toFixed(2))
      : null;

    const averageExpenses = hasForecastData
      ? Number((forecastExpenses / 3).toFixed(2))
      : null;

    const forecastMonths = [];

    for (let offset = 1; offset <= 3; offset += 1) {
      const date = new Date(
        now.getFullYear(),
        now.getMonth() + offset,
        1
      );

      forecastMonths.push({
        key: monthKey(date),
        label: monthLabel(date),
        income: averageIncome,
        expenses: averageExpenses,
        net:
          averageIncome === null ||
          averageExpenses === null
            ? null
            : Number(
                (averageIncome - averageExpenses).toFixed(2)
              ),
      });
    }

    return {
      conversionAvailable: true,
      currency: baseCurrency,
      rateDate: rateSet.rateDate,

      months,

      currentMonth: {
        income: Number(currentIncome.toFixed(2)),
        expenses: Number(currentExpenses.toFixed(2)),
        net: Number(
          (currentIncome - currentExpenses).toFixed(2)
        ),
      },

      categoryBreakdown,

      forecast: {
        available: hasForecastData,
        method: "Three completed calendar months average",
        baselineMonths: 3,
        transactionCount: forecastTransactionCount,
        averageIncome,
        averageExpenses,
        averageNet:
          averageIncome === null ||
          averageExpenses === null
            ? null
            : Number(
                (averageIncome - averageExpenses).toFixed(2)
              ),
        months: forecastMonths,
      },
    };
  } catch (error) {
    console.error(
      "Analytics currency conversion unavailable:",
      error
    );

    return {
      conversionAvailable: false,
      currency: baseCurrency,
      rateDate: null,
      months: [],
      currentMonth: null,
      categoryBreakdown: [],
      forecast: {
        available: false,
        months: [],
      },
      error:
        "Analytics are temporarily unavailable because current exchange rates could not be verified.",
    };
  }
}