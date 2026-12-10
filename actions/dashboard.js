
"use server";

import aj from "@/lib/arcjet";
import { db } from "@/lib/prisma";
import {
  convertAmount,
  getExchangeRatesToBase,
} from "@/lib/currency";
import { request } from "@arcjet/next";
import { auth, currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const serializeDecimal = (value) => {
  if (value === null || value === undefined) return value;

  if (Array.isArray(value)) {
    return value.map(serializeDecimal);
  }

  if (value instanceof Date) return value;

  if (typeof value === "object") {
    const output = {};

    for (const [key, item] of Object.entries(value)) {
      output[key] =
        item && typeof item.toNumber === "function"
          ? item.toNumber()
          : serializeDecimal(item);
    }

    return output;
  }

  return value;
};

function normalizeToMonthly(amount, interval) {
  switch (interval) {
    case "DAILY":
      return amount * (365 / 12);
    case "WEEKLY":
      return amount * (52 / 12);
    case "MONTHLY":
      return amount;
    case "YEARLY":
      return amount / 12;
    default:
      return null;
  }
}


export async function getOrCreateUser() {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const clerkUser = await currentUser();

  if (!clerkUser) {
    throw new Error("Unable to retrieve authenticated user.");
  }

  const email = clerkUser.emailAddresses?.[0]?.emailAddress;

  if (!email) {
    throw new Error("User email address not found.");
  }

  const userData = {
    email,
    name: `${clerkUser.firstName || ""} ${clerkUser.lastName || ""}`.trim(),
    imageUrl: clerkUser.imageUrl,
  };

  // Fast path: dashboard requests should not repeatedly upsert
  // the same user when several actions run concurrently.
  const existingUser = await db.user.findUnique({
    where: { clerkUserId: userId },
  });

  if (existingUser) {
    return existingUser;
  }

  // Only new-user provisioning needs the Serializable transaction.
  // Retry P2034 conflicts caused by concurrent first-time requests.
  const maxAttempts = 5;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await db.$transaction(
        async (tx) => {
          const deletionRequest =
            await tx.accountDeletionRequest.findUnique({
              where: { clerkUserId: userId },
              select: { id: true },
            });

          if (deletionRequest) {
            throw new Error(
              "Your Spendora account is scheduled for deletion."
            );
          }

          return tx.user.upsert({
            where: { clerkUserId: userId },
            update: userData,
            create: {
              clerkUserId: userId,
              ...userData,
            },
          });
        },
        {
          isolationLevel: "Serializable",
        }
      );
    } catch (error) {
      const isSerializationConflict = error?.code === "P2034";

      if (!isSerializationConflict || attempt === maxAttempts) {
        throw error;
      }

      // Brief backoff gives concurrent transactions time to finish.
      await new Promise((resolve) =>
        setTimeout(resolve, attempt * 100)
      );
    }
  }

  throw new Error("Unable to provision Spendora user.");
}


export async function getUserAccounts() {
  try {
    const user = await getOrCreateUser();

    const accounts = await db.account.findMany({
      where: {
        OR: [
          { userId: user.id },
          {
            members: {
              some: { userId: user.id },
            },
          },
        ],
      },
      orderBy: { createdAt: "desc" },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                imageUrl: true,
              },
            },
          },
        },
        _count: {
          select: { transactions: true },
        },
      },
    });

    return accounts.map((account) => ({
      ...serializeDecimal(account),
      currentUserId: user.id,
    }));
  } catch (error) {
    console.error("Account fetch error:", error);
    return [];
  }
}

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
          data: { isDefault: false },
        });
      }

      const created = await tx.account.create({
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
          accountId: created.id,
          userId: user.id,
          role: "OWNER",
        },
      });

      if (accountCount === 0) {
        await tx.user.update({
          where: { id: user.id },
          data: { baseCurrency: input.currency },
        });
      }

      return created;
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

export async function getDashboardData() {
  const user = await getOrCreateUser();
  const baseCurrency = user.baseCurrency || "USD";

  const transactionsRaw = await db.transaction.findMany({
    where: { userId: user.id },
    orderBy: { date: "desc" },
    include: {
      account: {
        select: {
          id: true,
          name: true,
          currency: true,
        },
      },
    },
  });

  const sourceCurrencies = transactionsRaw.map(
    (transaction) =>
      transaction.account?.currency || baseCurrency
  );

  let rateSet = null;
  let conversionError = null;

  try {
    rateSet = await getExchangeRatesToBase(
      baseCurrency,
      sourceCurrencies
    );
  } catch (error) {
    conversionError = error.message;
    console.error(
      "Dashboard currency conversion unavailable:",
      error
    );
  }

  const transactions = transactionsRaw.map((transaction) => {
    const serialized = serializeDecimal(transaction);

    const sourceCurrency =
      transaction.account?.currency || baseCurrency;

    const amount = Number(transaction.amount);
    const isCompleted =
      transaction.status === "COMPLETED";

    return {
      ...serialized,
      currency: sourceCurrency,
      normalizedAmount:
        isCompleted && rateSet
          ? convertAmount(
              amount,
              sourceCurrency,
              baseCurrency,
              rateSet
            )
          : isCompleted && sourceCurrency === baseCurrency
            ? amount
            : null,
      normalizedCurrency: baseCurrency,
    };
  });

  const subscriptions = transactionsRaw
    .filter((transaction) =>
      transaction.isRecurring &&
      transaction.type === "EXPENSE" &&
      transaction.status === "COMPLETED"
    )
    .map((subscription) => {
      const sourceCurrency =
        subscription.account?.currency || baseCurrency;

      const sourceMonthlyCost = normalizeToMonthly(
        Number(subscription.amount),
        subscription.recurringInterval
      );

      const monthlyCost =
        sourceMonthlyCost === null
          ? null
          : rateSet
            ? convertAmount(
                sourceMonthlyCost,
                sourceCurrency,
                baseCurrency,
                rateSet
              )
            : sourceCurrency === baseCurrency
              ? sourceMonthlyCost
              : null;

      return {
        id: subscription.id,
        name: subscription.description || "Recurring expense",
        monthlyCost,
        sourceMonthlyCost,
        sourceCurrency,
        currency: baseCurrency,
        recurringInterval: subscription.recurringInterval,
      };
    });

  const conversionAvailable = !conversionError;

  const totalMonthlySubscriptions = conversionAvailable
    ? subscriptions.reduce(
        (sum, item) => sum + (item.monthlyCost || 0),
        0
      )
    : null;

  return {
    transactions,
    subscriptions,
    totalMonthlySubscriptions,
    baseCurrency,
    rateDate: rateSet?.rateDate || null,
    conversionAvailable,
    conversionError,
  };
}
