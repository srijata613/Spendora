
"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import {
  convertAmount,
  getExchangeRatesToBase,
} from "@/lib/currency";

const categoryBudgetInputSchema = z.object({
  category: z.string().trim().min(1).max(80),
  amount: z.coerce
    .number()
    .finite()
    .positive()
    .max(9_999_999_999.99),
});

async function getAuthenticatedUser() {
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

  return user;
}

export async function getCategoryBudgets() {
  const user = await getAuthenticatedUser();

  const budgets = await db.categoryBudget.findMany({
    where: { userId: user.id },
    orderBy: { category: "asc" },
  });

  const baseCurrency = user.baseCurrency || "USD";

  if (budgets.length === 0) return [];

  try {
    const rateSet = await getExchangeRatesToBase(
      baseCurrency,
      budgets.map(
        (budget) => budget.currency || baseCurrency
      )
    );

    return budgets.map((budget) => {
      const originalCurrency =
        budget.currency || baseCurrency;

      const originalAmount = Number(budget.amount);

      return {
        ...budget,
        amount: convertAmount(
          originalAmount,
          originalCurrency,
          baseCurrency,
          rateSet
        ),
        currency: baseCurrency,
        originalAmount,
        originalCurrency,
        rateDate: rateSet.rateDate,
        conversionAvailable: true,
      };
    });
  } catch (error) {
    console.error(
      "Category budget conversion unavailable:",
      error
    );

    return budgets.map((budget) => ({
      ...budget,
      amount: null,
      currency: baseCurrency,
      originalAmount: Number(budget.amount),
      originalCurrency: budget.currency || baseCurrency,
      rateDate: null,
      conversionAvailable: false,
    }));
  }
}

export async function updateCategoryBudget(id, amount) {
  const user = await getAuthenticatedUser();

  const safeId = z.string().uuid().parse(id);

  const safeAmount = z.coerce
    .number()
    .finite()
    .positive()
    .max(9_999_999_999.99)
    .parse(amount);

  const result = await db.categoryBudget.updateMany({
    where: {
      id: safeId,
      userId: user.id,
    },
    data: {
      amount: safeAmount,
      currency: user.baseCurrency || "USD",
    },
  });

  if (result.count === 0) {
    throw new Error(
      "Budget not found or you do not have permission to update it."
    );
  }

  const updated = await db.categoryBudget.findFirst({
    where: {
      id: safeId,
      userId: user.id,
    },
  });

  revalidatePath("/dashboard");

  return {
    ...updated,
    amount: Number(updated.amount),
  };
}

export async function createCategoryBudget(data) {
  const user = await getAuthenticatedUser();
  const input = categoryBudgetInputSchema.parse(data ?? {});

  const created = await db.categoryBudget.create({
    data: {
      category: input.category,
      amount: input.amount,
      currency: user.baseCurrency || "USD",
      userId: user.id,
    },
  });

  revalidatePath("/dashboard");

  return {
    ...created,
    amount: Number(created.amount),
  };
}
