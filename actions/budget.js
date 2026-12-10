
"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  convertAmount,
  getExchangeRatesToBase,
} from "@/lib/currency";

const amountSchema = z.coerce
  .number()
  .finite()
  .positive()
  .max(9_999_999_999.99);

async function getAuthenticatedUser() {
  const { userId } = await auth();

  if (!userId) throw new Error("Unauthorized");

  const user = await db.user.findUnique({
    where: { clerkUserId: userId },
    select: { id: true, baseCurrency: true },
  });

  if (!user) throw new Error("User not found");

  return user;
}

export async function getCurrentBudget() {
  const user = await getAuthenticatedUser();

  const now = new Date();
  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    1
  );
  const end = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    1
  );

  const [budget, expenses] = await Promise.all([
    db.budget.findUnique({
      where: { userId: user.id },
    }),
    db.transaction.findMany({
      where: {
        userId: user.id,
        type: "EXPENSE",
        status: "COMPLETED",
        date: {
          gte: start,
          lt: end,
        },
      },
      include: {
        account: {
          select: { currency: true },
        },
      },
    }),
  ]);

  const currency =
    budget?.currency ||
    user.baseCurrency ||
    "USD";

  const currencies = expenses.map(
    (transaction) =>
      transaction.account?.currency || currency
  );

  try {
    const rateSet = await getExchangeRatesToBase(
      currency,
      currencies
    );

    const currentExpenses = expenses.reduce(
      (sum, transaction) => {
        const sourceCurrency =
          transaction.account?.currency || currency;

        return (
          sum +
          convertAmount(
            Number(transaction.amount),
            sourceCurrency,
            currency,
            rateSet
          )
        );
      },
      0
    );

    return {
      budget: budget ? Number(budget.amount) : 0,
      currentExpenses: Number(currentExpenses.toFixed(2)),
      currency,
      rateDate: rateSet.rateDate,
      conversionAvailable: true,
    };
  } catch (error) {
    console.error(
      "Monthly budget currency conversion unavailable:",
      error
    );

    return {
      budget: budget ? Number(budget.amount) : 0,
      currentExpenses: null,
      currency,
      rateDate: null,
      conversionAvailable: false,
      error:
        "Current exchange rates are unavailable. Cross-currency budget totals are hidden.",
    };
  }
}

export async function updateBudget(data) {
  try {
    const user = await getAuthenticatedUser();
    const amount = amountSchema.parse(data?.amount);

    const budget = await db.$transaction(async (tx) => {
      // Preserve the currency already associated with an existing budget.
      const existingBudget = await tx.budget.findUnique({
        where: { userId: user.id },
        select: { currency: true },
      });

      // New budgets use the user's current reporting currency.
      const currency =
        existingBudget?.currency ||
        user.baseCurrency ||
        "USD";

      return tx.budget.upsert({
        where: { userId: user.id },
        update: {
          amount,
          currency,
        },
        create: {
          amount,
          currency,
          userId: user.id,
        },
      });
    });

    revalidatePath("/dashboard");

    return {
      success: true,
      data: {
        ...budget,
        amount: Number(budget.amount),
      },
    };
  } catch (error) {
    console.error("Error updating budget:", error);

    return {
      success: false,
      error: error.message || "Could not update budget.",
    };
  }
}
