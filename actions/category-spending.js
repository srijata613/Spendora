
"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import {
  convertAmount,
  getExchangeRatesToBase,
} from "@/lib/currency";

export async function getCategorySpending() {
  const { userId } = await auth();

  if (!userId) throw new Error("Unauthorized");

  const user = await db.user.findUnique({
    where: { clerkUserId: userId },
    select: {
      id: true,
      baseCurrency: true,
    },
  });

  if (!user) throw new Error("User not found");

  const now = new Date();

  const currentStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    1
  );

  const nextStart = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    1
  );

  const previousStart = new Date(
    now.getFullYear(),
    now.getMonth() - 1,
    1
  );

  const transactions = await db.transaction.findMany({
    where: {
      userId: user.id,
      type: "EXPENSE",
      status: "COMPLETED",
      date: {
        gte: previousStart,
        lt: nextStart,
      },
    },
    include: {
      account: {
        select: { currency: true },
      },
    },
  });

  const baseCurrency = user.baseCurrency || "USD";

  const currencies = transactions.map(
    (transaction) =>
      transaction.account?.currency || baseCurrency
  );

  try {
    const rateSet = await getExchangeRatesToBase(
      baseCurrency,
      currencies
    );

    const current = new Map();
    const previous = new Map();

    for (const transaction of transactions) {
      const sourceCurrency =
        transaction.account?.currency || baseCurrency;

      const amount = convertAmount(
        Number(transaction.amount),
        sourceCurrency,
        baseCurrency,
        rateSet
      );

      const target =
        transaction.date >= currentStart
          ? current
          : previous;

      target.set(
        transaction.category,
        (target.get(transaction.category) || 0) + amount
      );
    }

    return {
      current: [...current].map(([category, amount]) => ({
        category,
        amount,
      })),
      previous: [...previous].map(([category, amount]) => ({
        category,
        amount,
      })),
      currency: baseCurrency,
      rateDate: rateSet.rateDate,
      conversionAvailable: true,
    };
  } catch (error) {
    console.error(
      "Category spending currency conversion failed:",
      error
    );

    return {
      current: [],
      previous: [],
      currency: baseCurrency,
      conversionAvailable: false,
      error:
        "Current exchange rates are unavailable. Cross-currency category totals are hidden.",
    };
  }
}
