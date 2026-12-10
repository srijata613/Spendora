"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { revalidatePath } from "next/cache";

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

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const user = await db.user.findUnique({
    where: { clerkUserId: userId },
    select: { id: true },
  });

  if (!user) {
    throw new Error("User not found");
  }

  return user;
}

export async function getCategoryBudgets() {
  const user = await getAuthenticatedUser();

  const budgets = await db.categoryBudget.findMany({
    where: { userId: user.id },
    orderBy: { category: "asc" },
  });

  return budgets.map((budget) => ({
    ...budget,
    amount: Number(budget.amount),
  }));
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
      userId: user.id,
    },
  });

  revalidatePath("/dashboard");

  return {
    ...created,
    amount: Number(created.amount),
  };
}