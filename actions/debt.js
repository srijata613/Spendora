
"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const debtSchema = z.object({
  name: z.string().trim().min(1).max(100),
  balance: z.coerce
    .number()
    .finite()
    .positive()
    .max(9_999_999_999.99),
  interestRate: z.coerce
    .number()
    .finite()
    .min(0)
    .max(1000),
  minimumPayment: z.coerce
    .number()
    .finite()
    .min(0)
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

export async function getUserDebts() {
  const user = await getAuthenticatedUser();

  const debts = await db.debt.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });

  return debts.map((debt) => ({
    ...debt,
    balance: Number(debt.balance),
    minimumPayment: Number(debt.minimumPayment),
    currency: debt.currency || user.baseCurrency || "USD",
  }));
}

export async function createDebt(data) {
  try {
    const user = await getAuthenticatedUser();
    const input = debtSchema.parse(data ?? {});

    const debt = await db.debt.create({
      data: {
        ...input,
        currency: user.baseCurrency || "USD",
        userId: user.id,
      },
    });

    revalidatePath("/dashboard");

    return {
      success: true,
      data: {
        ...debt,
        balance: Number(debt.balance),
        minimumPayment: Number(debt.minimumPayment),
      },
    };
  } catch (error) {
    console.error("Create debt error:", error);

    return {
      success: false,
      message: error.message || "Could not create debt.",
    };
  }
}

export async function deleteDebt(id) {
  try {
    const user = await getAuthenticatedUser();
    const safeId = z.string().uuid().parse(id);

    const result = await db.debt.deleteMany({
      where: {
        id: safeId,
        userId: user.id,
      },
    });

    if (result.count === 0) {
      throw new Error("Debt not found.");
    }

    revalidatePath("/dashboard");

    return { success: true };
  } catch (error) {
    console.error("Debt delete error:", error);

    return {
      success: false,
      message: error.message || "Could not delete debt.",
    };
  }
}
