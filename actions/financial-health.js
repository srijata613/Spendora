
"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { calculateFinancialHealth } from "@/lib/ai/financial-health";
import {
  convertAmount,
  getExchangeRatesToBase,
} from "@/lib/currency";

export async function getFinancialHealthScore() {
  const { userId } = await auth();

  if (!userId) return null;

  const user = await db.user.findUnique({
    where: { clerkUserId: userId },
    select: {
      id: true,
      baseCurrency: true,
    },
  });

  if (!user) return null;

  const periodEnd = new Date();
  const periodStart = new Date(periodEnd);
  periodStart.setFullYear(periodStart.getFullYear() - 1);

  const [transactions, debts, budget] = await Promise.all([
    db.transaction.findMany({
      where: {
        userId: user.id,
        status: "COMPLETED",
        date: {
          gte: periodStart,
          lte: periodEnd,
        },
      },
      include: {
        account: {
          select: { currency: true },
        },
      },
    }),
    db.debt.findMany({
      where: { userId: user.id },
    }),
    db.budget.findUnique({
      where: { userId: user.id },
    }),
  ]);

  const baseCurrency = user.baseCurrency || "USD";

  const currencies = [
    ...transactions.map(
      (item) => item.account?.currency || baseCurrency
    ),
    ...debts.map(
      (item) => item.currency || baseCurrency
    ),
    ...(budget
      ? [budget.currency || baseCurrency]
      : []),
  ];

  try {
    const rateSet = await getExchangeRatesToBase(
      baseCurrency,
      currencies
    );

    let income = 0;
    let expenses = 0;
    let debt = 0;

    for (const transaction of transactions) {
      const currency =
        transaction.account?.currency || baseCurrency;

      const amount = convertAmount(
        Number(transaction.amount),
        currency,
        baseCurrency,
        rateSet
      );

      if (transaction.type === "INCOME") {
        income += amount;
      }

      if (transaction.type === "EXPENSE") {
        expenses += amount;
      }
    }

    for (const item of debts) {
      debt += convertAmount(
        Number(item.balance),
        item.currency || baseCurrency,
        baseCurrency,
        rateSet
      );
    }

    const monthlyBudget = budget
      ? convertAmount(
          Number(budget.amount),
          budget.currency || baseCurrency,
          baseCurrency,
          rateSet
        )
      : 0;

    return calculateFinancialHealth({
      income,
      expenses,
      debt,
      budget: monthlyBudget * 12,
    });
  } catch (error) {
    console.error(
      "Financial health calculation unavailable:",
      error
    );

    return null;
  }
}
