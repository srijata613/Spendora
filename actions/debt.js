"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  convertAmount,
  getExchangeRatesToBase,
} from "@/lib/currency";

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

const planSchema = z.object({
  strategy: z.enum(["SNOWBALL", "AVALANCHE"]),
  extraMonthlyPayment: z.coerce
    .number()
    .finite()
    .min(0)
    .max(9_999_999_999.99),
});

const paymentSchema = z.object({
  debtId: z.string().uuid(),
  amount: z.coerce
    .number()
    .finite()
    .positive()
    .max(9_999_999_999.99),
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

  const defaultPlan = {
    strategy: "AVALANCHE",
    extraMonthlyPayment: 0,
    currency: baseCurrency,
  };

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
        id: debt.id,
        name: debt.name,
        interestRate: debt.interestRate,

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

        createdAt: debt.createdAt,

        payments: debt.payments.map(serializePayment),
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
        id: debt.id,
        name: debt.name,
        balance: Number(debt.balance),
        minimumPayment: Number(debt.minimumPayment),
        interestRate: debt.interestRate,
        currency: debt.currency || baseCurrency,
        originalBalance: Number(debt.balance),
        originalMinimumPayment: Number(
          debt.minimumPayment
        ),
        originalCurrency: debt.currency || baseCurrency,
        createdAt: debt.createdAt,
        payments: debt.payments.map(serializePayment),
      })),
      currency: baseCurrency,
      plan: {
        strategy: storedPlan?.strategy || "AVALANCHE",
        extraMonthlyPayment: null,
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

export async function updateDebtRepaymentPlan(data) {
  const user = await getAuthenticatedUser();
  const input = planSchema.parse(data ?? {});

  const currency = user.baseCurrency || "USD";

  const plan = await db.debtRepaymentPlan.upsert({
    where: {
      userId: user.id,
    },
    update: {
      strategy: input.strategy,
      extraMonthlyPayment:
        input.extraMonthlyPayment,
      currency,
    },
    create: {
      strategy: input.strategy,
      extraMonthlyPayment:
        input.extraMonthlyPayment,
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
}

export async function recordDebtPayment(data) {
  const user = await getAuthenticatedUser();
  const input = paymentSchema.parse(data ?? {});

  const amount = Number(input.amount.toFixed(2));

  try {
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
          "The payment cannot exceed the current outstanding balance. Refresh and try again."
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
          id: true,
          balance: true,
        },
      });

      return {
        payment,
        remainingBalance: Number(
          updatedDebt.balance
        ),
        currency: debt.currency || user.baseCurrency || "USD",
      };
    });

    revalidatePath("/dashboard");

    return {
      success: true,
      data: {
        ...result.payment,
        amount: Number(result.payment.amount),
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