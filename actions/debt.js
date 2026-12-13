
"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  convertAmount,
  getExchangeRatesToBase,
} from "@/lib/currency";

const MAX_AMOUNT = 9_999_999_999.99;

const amountSchema = z.coerce
  .number()
  .finite()
  .min(0)
  .max(MAX_AMOUNT);

const dueDaySchema = z.preprocess(
  (value) =>
    value === "" || value === null || value === undefined
      ? null
      : Number(value),
  z.number().int().min(1).max(28).nullable()
);

const debtSchema = z.object({
  name: z.string().trim().min(1).max(100),
  balance: z.coerce
    .number()
    .finite()
    .positive()
    .max(MAX_AMOUNT),
  interestRate: z.coerce
    .number()
    .finite()
    .min(0)
    .max(1000),
  minimumPayment: amountSchema,
  paymentDueDay: dueDaySchema.optional(),
});

const debtUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  interestRate: z.coerce
    .number()
    .finite()
    .min(0)
    .max(1000),
  minimumPayment: amountSchema,
  paymentDueDay: dueDaySchema.optional(),
});

const planSchema = z.object({
  strategy: z.enum(["SNOWBALL", "AVALANCHE"]),
  extraMonthlyPayment: amountSchema,
});

const paymentSchema = z.object({
  debtId: z.string().uuid(),
  amount: z.coerce
    .number()
    .finite()
    .positive()
    .max(MAX_AMOUNT),
  note: z.string().trim().max(200).optional(),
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

function serializePayment(payment) {
  return {
    ...payment,
    amount: Number(payment.amount),
  };
}

function serializeDebt(debt) {
  return {
    ...debt,
    balance: Number(debt.balance),
    minimumPayment: Number(debt.minimumPayment),
    payments: debt.payments?.map(serializePayment) || [],
  };
}

export async function getDebtPlannerData() {
  const user = await getAuthenticatedUser();
  const baseCurrency = user.baseCurrency || "USD";

  const [records, storedPlan] = await Promise.all([
    db.debt.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        payments: {
          orderBy: { paidAt: "desc" },
          take: 5,
        },
      },
    }),

    db.debtRepaymentPlan.findUnique({
      where: { userId: user.id },
    }),
  ]);

  if (records.length === 0 && !storedPlan) {
    return {
      debts: [],
      currency: baseCurrency,
      plan: {
        strategy: "AVALANCHE",
        extraMonthlyPayment: 0,
        currency: baseCurrency,
      },
      conversionAvailable: true,
    };
  }

  try {
    const rateSet = await getExchangeRatesToBase(
      baseCurrency,
      [
        ...records.map(
          (debt) => debt.currency || baseCurrency
        ),
        storedPlan?.currency || baseCurrency,
      ]
    );

    const debts = records.map((debt) => {
      const originalCurrency =
        debt.currency || baseCurrency;

      const originalBalance = Number(debt.balance);
      const originalMinimumPayment = Number(
        debt.minimumPayment
      );

      return {
        ...serializeDebt(debt),

        balance: convertAmount(
          originalBalance,
          originalCurrency,
          baseCurrency,
          rateSet
        ),

        minimumPayment: convertAmount(
          originalMinimumPayment,
          originalCurrency,
          baseCurrency,
          rateSet
        ),

        currency: baseCurrency,
        originalBalance,
        originalMinimumPayment,
        originalCurrency,
      };
    });

    const extraMonthlyPayment = storedPlan
      ? convertAmount(
          Number(storedPlan.extraMonthlyPayment),
          storedPlan.currency || baseCurrency,
          baseCurrency,
          rateSet
        )
      : 0;

    return {
      debts,
      currency: baseCurrency,
      plan: {
        strategy: storedPlan?.strategy || "AVALANCHE",
        extraMonthlyPayment,
        currency: baseCurrency,
      },
      conversionAvailable: true,
      rateDate: rateSet.rateDate,
    };
  } catch (error) {
    console.error(
      "Debt currency conversion unavailable:",
      error
    );

    return {
      debts: records.map((debt) => ({
        ...serializeDebt(debt),
        currency: debt.currency || baseCurrency,
        originalBalance: Number(debt.balance),
        originalMinimumPayment: Number(
          debt.minimumPayment
        ),
        originalCurrency: debt.currency || baseCurrency,
      })),

      currency: baseCurrency,

      plan: {
        strategy: storedPlan?.strategy || "AVALANCHE",
        extraMonthlyPayment: storedPlan
          ? null
          : 0,
        currency: baseCurrency,
      },

      conversionAvailable: false,
      rateDate: null,
    };
  }
}

export async function getUserDebts() {
  const result = await getDebtPlannerData();
  return result.debts;
}

export async function createDebt(data) {
  try {
    const user = await getAuthenticatedUser();
    const input = debtSchema.parse(data ?? {});

    const debt = await db.debt.create({
      data: {
        name: input.name,
        balance: input.balance,
        interestRate: input.interestRate,
        minimumPayment: input.minimumPayment,
        paymentDueDay: input.paymentDueDay ?? null,
        currency: user.baseCurrency || "USD",
        userId: user.id,
      },
    });

    revalidatePath("/dashboard");
    revalidatePath("/calendar");

    return {
      success: true,
      data: serializeDebt(debt),
    };
  } catch (error) {
    console.error("Create debt error:", error);

    return {
      success: false,
      message: error.message || "Could not create debt.",
    };
  }
}

export async function updateDebtDetails(id, data) {
  try {
    const user = await getAuthenticatedUser();
    const safeId = z.string().uuid().parse(id);
    const input = debtUpdateSchema.parse(data ?? {});

    const result = await db.debt.updateMany({
      where: {
        id: safeId,
        userId: user.id,
      },
      data: {
        name: input.name,
        interestRate: input.interestRate,
        minimumPayment: input.minimumPayment,
        paymentDueDay: input.paymentDueDay ?? null,
      },
    });

    if (result.count !== 1) {
      throw new Error("Debt not found.");
    }

    const updated = await db.debt.findFirst({
      where: {
        id: safeId,
        userId: user.id,
      },
      include: {
        payments: {
          orderBy: { paidAt: "desc" },
          take: 5,
        },
      },
    });

    revalidatePath("/dashboard");
    revalidatePath("/calendar");

    return {
      success: true,
      data: serializeDebt(updated),
    };
  } catch (error) {
    console.error("Update debt error:", error);

    return {
      success: false,
      message: error.message || "Could not update debt.",
    };
  }
}

export async function updateDebtRepaymentPlan(data) {
  try {
    const user = await getAuthenticatedUser();
    const input = planSchema.parse(data ?? {});
    const currency = user.baseCurrency || "USD";

    const plan = await db.debtRepaymentPlan.upsert({
      where: {
        userId: user.id,
      },
      update: {
        strategy: input.strategy,
        extraMonthlyPayment: input.extraMonthlyPayment,
        currency,
      },
      create: {
        strategy: input.strategy,
        extraMonthlyPayment: input.extraMonthlyPayment,
        currency,
        userId: user.id,
      },
    });

    revalidatePath("/dashboard");

    return {
      success: true,
      data: {
        ...plan,
        extraMonthlyPayment: Number(
          plan.extraMonthlyPayment
        ),
      },
    };
  } catch (error) {
    console.error("Save debt plan error:", error);

    return {
      success: false,
      message: error.message || "Could not save repayment plan.",
    };
  }
}

export async function recordDebtPayment(data) {
  try {
    const user = await getAuthenticatedUser();
    const input = paymentSchema.parse(data ?? {});
    const amount = Number(input.amount.toFixed(2));

    const result = await db.$transaction(async (tx) => {
      const debt = await tx.debt.findFirst({
        where: {
          id: input.debtId,
          userId: user.id,
        },
        select: {
          id: true,
          balance: true,
          currency: true,
        },
      });

      if (!debt) {
        throw new Error("Debt not found.");
      }

      const update = await tx.debt.updateMany({
        where: {
          id: input.debtId,
          userId: user.id,
          balance: {
            gte: amount,
          },
        },
        data: {
          balance: {
            decrement: amount,
          },
        },
      });

      if (update.count !== 1) {
        throw new Error(
          "Payment exceeds the current outstanding balance. Refresh and try again."
        );
      }

      const payment = await tx.debtPayment.create({
        data: {
          debtId: input.debtId,
          userId: user.id,
          amount,
          note: input.note || null,
        },
      });

      const updatedDebt = await tx.debt.findFirst({
        where: {
          id: input.debtId,
          userId: user.id,
        },
        select: {
          balance: true,
        },
      });

      return {
        payment,
        remainingBalance: Number(updatedDebt.balance),
        currency:
          debt.currency || user.baseCurrency || "USD",
      };
    });

    revalidatePath("/dashboard");
    revalidatePath("/calendar");

    return {
      success: true,
      data: {
        ...serializePayment(result.payment),
        remainingBalance: result.remainingBalance,
        currency: result.currency,
      },
    };
  } catch (error) {
    console.error("Debt payment error:", error);

    return {
      success: false,
      message: error.message || "Could not record payment.",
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

    if (result.count !== 1) {
      throw new Error("Debt not found.");
    }

    revalidatePath("/dashboard");
    revalidatePath("/calendar");

    return { success: true };
  } catch (error) {
    console.error("Debt delete error:", error);

    return {
      success: false,
      message: error.message || "Could not delete debt.",
    };
  }
}