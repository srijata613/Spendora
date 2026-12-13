
"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  convertAmount,
  getExchangeRatesToBase,
} from "@/lib/currency";
import { createInAppNotification } from "@/lib/p2-notifications";

const MAX_AMOUNT = 9_999_999_999.99;

const amountSchema = z.coerce
  .number()
  .finite()
  .positive()
  .max(MAX_AMOUNT);

const optionalAmountSchema = z.preprocess(
  (value) =>
    value === "" || value === null || value === undefined
      ? null
      : Number(value),
  z.number().finite().positive().max(MAX_AMOUNT).nullable()
);

const optionalDateSchema = z.preprocess(
  (value) =>
    value === "" || value === null || value === undefined
      ? null
      : value,
  z.coerce.date().nullable()
);

const frequencySchema = z.enum([
  "WEEKLY",
  "MONTHLY",
]).nullable();

const goalInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(1000).optional().nullable(),
  targetAmount: amountSchema,
  targetDate: optionalDateSchema,
  recurringContributionAmount: optionalAmountSchema,
  contributionFrequency: frequencySchema.optional(),
  nextContributionDate: optionalDateSchema,
});

async function getAuthenticatedUser() {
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

  return user;
}

function serializeGoal(goal) {
  return {
    ...goal,
    targetAmount: Number(goal.targetAmount),
    recurringContributionAmount:
      goal.recurringContributionAmount === null
        ? null
        : Number(goal.recurringContributionAmount),

    contributions: (goal.contributions || []).map(
      (contribution) => ({
        ...contribution,
        amount: Number(contribution.amount),
      })
    ),
  };
}

function validateRecurringSettings(input) {
  const hasFrequency = Boolean(input.contributionFrequency);

  const hasAmount =
    input.recurringContributionAmount !== null &&
    input.recurringContributionAmount !== undefined;

  const hasDate = Boolean(input.nextContributionDate);

  if (hasFrequency !== hasAmount || hasFrequency !== hasDate) {
    throw new Error(
      "For a recurring contribution, provide the amount, frequency and next contribution date together."
    );
  }
}

export async function getSavingsGoalsPageData() {
  const user = await getAuthenticatedUser();

  const [goals, accounts, transactions] = await Promise.all([
    db.savingsGoal.findMany({
      where: { userId: user.id },
      include: {
        contributions: {
          orderBy: {
            contributionDate: "desc",
          },
          take: 10,
          include: {
            account: {
              select: {
                name: true,
                currency: true,
              },
            },
            transaction: {
              select: {
                description: true,
                category: true,
              },
            },
          },
        },
      },
      orderBy: [
        { status: "asc" },
        { createdAt: "desc" },
      ],
    }),

    db.account.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        name: true,
        currency: true,
      },
      orderBy: [
        { isDefault: "desc" },
        { name: "asc" },
      ],
    }),

    db.transaction.findMany({
      where: {
        userId: user.id,
        status: "COMPLETED",
      },
      select: {
        id: true,
        type: true,
        amount: true,
        description: true,
        category: true,
        date: true,
        accountId: true,
        account: {
          select: {
            name: true,
            currency: true,
          },
        },
      },
      orderBy: { date: "desc" },
      take: 100,
    }),
  ]);

  const aggregates = await Promise.all(
    goals.map((goal) =>
      db.savingsGoalContribution.aggregate({
        where: {
          goalId: goal.id,
          userId: user.id,
        },
        _sum: {
          amount: true,
        },
      })
    )
  );

  return {
    currency: user.baseCurrency || "USD",

    goals: goals.map((goal, index) => ({
      ...serializeGoal(goal),
      totalSaved: Number(
        aggregates[index]._sum.amount || 0
      ),
    })),

    accounts,

    transactions: transactions.map((transaction) => ({
      ...transaction,
      amount: Number(transaction.amount),
    })),
  };
}

export async function createSavingsGoal(data) {
  try {
    const user = await getAuthenticatedUser();
    const input = goalInputSchema.parse(data ?? {});

    validateRecurringSettings(input);

    const goal = await db.savingsGoal.create({
      data: {
        name: input.name,
        description: input.description || null,
        targetAmount: input.targetAmount,
        currency: user.baseCurrency || "USD",
        targetDate: input.targetDate || null,
        recurringContributionAmount:
          input.recurringContributionAmount ?? null,
        contributionFrequency:
          input.contributionFrequency || null,
        nextContributionDate:
          input.nextContributionDate || null,
        status: "ACTIVE",
        userId: user.id,
      },
    });

    revalidatePath("/goals");
    revalidatePath("/calendar");
    revalidatePath("/dashboard");

    return {
      success: true,
      data: serializeGoal(goal),
    };
  } catch (error) {
    console.error("Create savings goal failed:", error);

    return {
      success: false,
      error: error.message || "Could not create savings goal.",
    };
  }
}

export async function updateSavingsGoal(id, data) {
  try {
    const user = await getAuthenticatedUser();
    const safeId = z.string().uuid().parse(id);
    const input = goalInputSchema.parse(data ?? {});

    validateRecurringSettings(input);

    const result = await db.savingsGoal.updateMany({
      where: {
        id: safeId,
        userId: user.id,
        status: {
          in: ["ACTIVE", "PAUSED"],
        },
      },
      data: {
        name: input.name,
        description: input.description || null,
        targetAmount: input.targetAmount,
        targetDate: input.targetDate || null,
        recurringContributionAmount:
          input.recurringContributionAmount ?? null,
        contributionFrequency:
          input.contributionFrequency || null,
        nextContributionDate:
          input.nextContributionDate || null,
      },
    });

    if (result.count !== 1) {
      throw new Error(
        "Goal not found or cannot be edited in its current state."
      );
    }

    revalidatePath("/goals");
    revalidatePath("/calendar");

    return { success: true };
  } catch (error) {
    console.error("Update savings goal failed:", error);

    return {
      success: false,
      error: error.message || "Could not update savings goal.",
    };
  }
}

export async function recordSavingsContribution(data) {
  try {
    const user = await getAuthenticatedUser();

    const input = z.object({
      goalId: z.string().uuid(),
      amount: amountSchema,
      accountId: z.string().uuid(),
      transactionId: z.string().uuid().optional().nullable(),
      note: z.string().trim().max(200).optional().nullable(),
      contributionDate: optionalDateSchema,
    }).parse(data ?? {});

    const goal = await db.savingsGoal.findFirst({
      where: {
        id: input.goalId,
        userId: user.id,
        status: "ACTIVE",
      },
    });

    if (!goal) {
      throw new Error(
        "Active savings goal not found."
      );
    }

    const account = await db.account.findFirst({
      where: {
        id: input.accountId,
        userId: user.id,
      },
      select: {
        id: true,
        currency: true,
      },
    });

    if (!account) {
      throw new Error(
        "Choose an account that you own."
      );
    }

    let linkedTransaction = null;

    if (input.transactionId) {
      linkedTransaction = await db.transaction.findFirst({
        where: {
          id: input.transactionId,
          userId: user.id,
          accountId: account.id,
          status: "COMPLETED",
        },
        include: {
          account: {
            select: {
              currency: true,
            },
          },
        },
      });

      if (!linkedTransaction) {
        throw new Error(
          "The linked transaction must be a completed transaction in the selected account."
        );
      }

      const existingContribution =
        await db.savingsGoalContribution.findUnique({
          where: {
            transactionId: linkedTransaction.id,
          },
          select: { id: true },
        });

      if (existingContribution) {
        throw new Error(
          "This transaction is already linked to a savings contribution."
        );
      }

      const sourceCurrency =
        linkedTransaction.account.currency || goal.currency;

      const rateSet = await getExchangeRatesToBase(
        goal.currency,
        [sourceCurrency]
      );

      const transactionValue = convertAmount(
        Number(linkedTransaction.amount),
        sourceCurrency,
        goal.currency,
        rateSet
      );

      if (input.amount > transactionValue + 0.005) {
        throw new Error(
          "The contribution cannot exceed the linked transaction amount."
        );
      }
    }

    const result = await db.$transaction(async (tx) => {
      const contribution =
        await tx.savingsGoalContribution.create({
          data: {
            goalId: goal.id,
            userId: user.id,
            amount: input.amount,
            currency: goal.currency,
            accountId: account.id,
            transactionId: linkedTransaction?.id || null,
            contributionDate:
              input.contributionDate || new Date(),
            note: input.note || null,
          },
        });

      const aggregate =
        await tx.savingsGoalContribution.aggregate({
          where: {
            goalId: goal.id,
            userId: user.id,
          },
          _sum: {
            amount: true,
          },
        });

      const totalSaved = Number(
        aggregate._sum.amount || 0
      );

      const targetAmount = Number(goal.targetAmount);

      if (totalSaved >= targetAmount) {
        await tx.savingsGoal.updateMany({
          where: {
            id: goal.id,
            userId: user.id,
            status: "ACTIVE",
          },
          data: {
            status: "COMPLETED",
          },
        });
      }

      return {
        contribution,
        totalSaved,
        targetAmount,
      };
    });

    const previousAggregate =
      await db.savingsGoalContribution.aggregate({
        where: {
          goalId: goal.id,
          userId: user.id,
          id: {
            not: result.contribution.id,
          },
        },
        _sum: { amount: true },
      });

    const previousTotal = Number(
      previousAggregate._sum.amount || 0
    );

    const thresholds = [25, 50, 75, 100];

    const previousPercentage =
      (previousTotal / result.targetAmount) * 100;

    const currentPercentage =
      (result.totalSaved / result.targetAmount) * 100;

    const crossed = thresholds.filter(
      (threshold) =>
        previousPercentage < threshold &&
        currentPercentage >= threshold
    );

    // Notifications are best-effort. A failure here must not
    // make an already-committed contribution appear unsuccessful.
    try {
      const preferences =
        await db.notificationPreference.findUnique({
          where: { userId: user.id },
          select: {
            inAppEnabled: true,
            savingsMilestones: true,
          },
        });

      const milestonesEnabled =
        preferences?.inAppEnabled !== false &&
        preferences?.savingsMilestones !== false;

      if (milestonesEnabled) {
        for (const threshold of crossed) {
          await createInAppNotification({
            userId: user.id,
            type: "SAVINGS_MILESTONE",
            title:
              threshold === 100
                ? "Savings goal completed"
                : `${threshold}% savings milestone reached`,
            message:
              threshold === 100
                ? `You reached your target for ${goal.name}.`
                : `You've saved ${threshold}% of your target for ${goal.name}.`,
            href: "/goals",
            dedupeKey: `savings-goal:${goal.id}:milestone:${threshold}`,
          });
        }
      }
    } catch (notificationError) {
      console.error(
        "Savings milestone notification failed:",
        notificationError
      );
    }

    revalidatePath("/goals");
    revalidatePath("/calendar");
    revalidatePath("/notifications");

    return {
      success: true,
      contribution: {
        ...result.contribution,
        amount: Number(result.contribution.amount),
      },
      totalSaved: result.totalSaved,
      targetAmount: result.targetAmount,
    };
  } catch (error) {
    console.error(
      "Record savings contribution failed:",
      error
    );

    return {
      success: false,
      error:
        error.message || "Could not record contribution.",
    };
  }
}

export async function updateSavingsGoalStatus(id, status) {
  try {
    const user = await getAuthenticatedUser();

    const safeId = z.string().uuid().parse(id);

    const safeStatus = z.enum([
      "ACTIVE",
      "PAUSED",
      "ARCHIVED",
    ]).parse(status);

    const allowedStatuses =
      safeStatus === "ARCHIVED"
        ? ["ACTIVE", "PAUSED", "COMPLETED"]
        : ["ACTIVE", "PAUSED"];

    const result = await db.savingsGoal.updateMany({
      where: {
        id: safeId,
        userId: user.id,
        status: {
          in: allowedStatuses,
        },
      },
      data: {
        status: safeStatus,
      },
    });

    if (result.count !== 1) {
      throw new Error(
        "Goal not found or cannot be changed to this status."
      );
    }

    revalidatePath("/goals");
    revalidatePath("/calendar");
    revalidatePath("/dashboard");

    return { success: true };
  } catch (error) {
    console.error("Update savings goal status failed:", error);

    return {
      success: false,
      error: error.message || "Could not update savings goal.",
    };
  }
}
