"use server";

import aj from "@/lib/arcjet";
import { db } from "@/lib/prisma";
import { convertToUSD } from "@/lib/currency";
import { request } from "@arcjet/next";
import { auth, currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

/* ---------------- Helpers ---------------- */

const serializeDecimal = (obj) => {
  if (!obj) return obj;

  if (Array.isArray(obj)) {
    return obj.map(serializeDecimal);
  }

  if (obj instanceof Date) {
    return obj;
  }

  if (typeof obj === "object") {
    const serialized = {};

    for (const key in obj) {
      const value = obj[key];

      if (value && typeof value.toNumber === "function") {
        serialized[key] = value.toNumber();
      } else if (value instanceof Date) {
        serialized[key] = value;
      } else if (typeof value === "object") {
        serialized[key] = serializeDecimal(value);
      } else {
        serialized[key] = value;
      }
    }

    return serialized;
  }

  return obj;
};

/* -------- Normalize recurring to monthly -------- */

function normalizeToMonthly(amount, interval) {
  switch (interval) {
    case "DAILY":
      return amount * 30;

    case "WEEKLY":
      return amount * 4;

    case "MONTHLY":
      return amount;

    case "YEARLY":
      return amount / 12;

    default:
      return amount;
  }
}

/* ---------------- Ensure user exists ---------------- */

async function getOrCreateUser() {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const clerkUser = await currentUser();

  if (!clerkUser) {
    throw new Error("Clerk user not found");
  }

  const email =
    clerkUser.emailAddresses?.[0]?.emailAddress ||
    "unknown@email.com";

  let user = await db.user.findUnique({
    where: { clerkUserId: userId },
  });

  if (!user) {
    user = await db.user.create({
      data: {
        clerkUserId: userId,
        email,
        name: clerkUser.firstName || "",
        imageUrl: clerkUser.imageUrl || "",
      },
    });
  }

  return user;
}

/* ---------------- Get User Accounts ---------------- */

export async function getUserAccounts() {
  try {
    const user = await getOrCreateUser();

    const accounts = await db.account.findMany({
      where: {
        OR: [
          { userId: user.id },
          {
            members: {
              some: {
                userId: user.id,
              },
            },
          },
        ],
      },

      orderBy: {
        createdAt: "desc",
      },

      include: {
        _count: {
          select: {
            transactions: true,
          },
        },
      },
    });

    return accounts.map(serializeDecimal);
  } catch (error) {
    console.error("Account fetch error:", error);
    return [];
  }
}

/* ---------------- Create Account ---------------- */

const accountInputSchema = z.object({
  name: z.string().trim().min(1).max(80),

  type: z.enum(["CURRENT", "SAVINGS"]).default("CURRENT"),

  balance: z.coerce
    .number()
    .finite()
    .min(-9_999_999_999.99)
    .max(9_999_999_999.99),

  currency: z.enum(["USD", "INR", "EUR", "GBP"]).default("USD"),

  isDefault: z.boolean().default(false),
});

export async function createAccount(data) {
  try {
    const user = await getOrCreateUser();

    const input = accountInputSchema.parse(data ?? {});

    const req = await request();

    const decision = await aj.protect(req, {
      userId: user.clerkUserId,
      requested: 1,
    });

    if (decision.isDenied()) {
      if (decision.reason.isRateLimit()) {
        throw new Error(
          "Too many requests. Please try again later."
        );
      }

      throw new Error("Request blocked");
    }

    const account = await db.$transaction(async (tx) => {
      const accountCount = await tx.account.count({
        where: { userId: user.id },
      });

      const shouldBeDefault =
        accountCount === 0 || input.isDefault;

      if (shouldBeDefault) {
        await tx.account.updateMany({
          where: {
            userId: user.id,
            isDefault: true,
          },
          data: {
            isDefault: false,
          },
        });
      }

      const createdAccount = await tx.account.create({
        data: {
          name: input.name,
          type: input.type,
          balance: input.balance,
          currency: input.currency,
          userId: user.id,
          isDefault: shouldBeDefault,
        },
      });

      await tx.accountMember.create({
        data: {
          accountId: createdAccount.id,
          userId: user.id,
          role: "OWNER",
        },
      });

      return createdAccount;
    });

    revalidatePath("/dashboard");

    return {
      success: true,
      data: serializeDecimal(account),
    };
  } catch (error) {
    console.error("Create account error:", error);

    return {
      success: false,
      message: error.message || "Could not create account.",
    };
  }
}

/* ---------------- Dashboard Data ---------------- */

export async function getDashboardData() {
  try {
    const user = await getOrCreateUser();

    const transactionsRaw = await db.transaction.findMany({
      where: { userId: user.id },

      orderBy: {
        date: "desc",
      },

      include: {
        account: true,
      },
    });

    const transactions = transactionsRaw.map((t) => {
      const serialized = serializeDecimal(t);

      const amount = Number(serialized.amount);

      const normalizedAmount = convertToUSD(
        amount,
        t.account?.currency || "USD"
      );

      return {
        ...serialized,
        normalizedAmount,
      };
    });

    const recurring = transactionsRaw.filter(
      (t) => t.isRecurring && t.type === "EXPENSE"
    );

    const subscriptions = recurring.map((sub) => {
      const amount = Number(sub.amount);

      const monthlyCost = normalizeToMonthly(
        amount,
        sub.recurringInterval
      );

      return {
        id: sub.id,
        name: sub.description || "Subscription",
        monthlyCost,
      };
    });

    const totalMonthlySubscriptions = subscriptions.reduce(
      (sum, sub) => sum + sub.monthlyCost,
      0
    );

    return {
      transactions,
      subscriptions,
      totalMonthlySubscriptions,
    };
  } catch (error) {
    console.error("Dashboard fetch error:", error);

    return {
      transactions: [],
      subscriptions: [],
      totalMonthlySubscriptions: 0,
    };
  }
}

/* ---------------- Upcoming Bills ---------------- */

export async function getUpcomingBills() {
  try {
    const user = await getOrCreateUser();

    const today = new Date();

    const bills = await db.transaction.findMany({
      where: {
        userId: user.id,
        isRecurring: true,
        type: "EXPENSE",
        nextRecurringDate: {
          gte: today,
        },
      },

      orderBy: {
        nextRecurringDate: "asc",
      },

      take: 10,
    });

    return bills.map((bill) => ({
      id: bill.id,
      name: bill.description || "Bill",
      amount: Number(bill.amount),
      dueDate: bill.nextRecurringDate,
    }));
  } catch (error) {
    console.error("Upcoming bills error:", error);
    return [];
  }
}