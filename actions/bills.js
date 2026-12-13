
"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addRecurringInterval } from "@/lib/recurrence";

const billIdSchema = z.string().uuid();

const billInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  amount: z.coerce
    .number()
    .finite()
    .positive()
    .max(9_999_999_999.99),
  dueDate: z.coerce.date(),
  recurringInterval: z.enum([
    "DAILY",
    "WEEKLY",
    "MONTHLY",
    "YEARLY",
  ]).nullable().optional(),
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

function serializeBill(bill) {
  return {
    ...bill,
    amount: Number(bill.amount),
  };
}

export async function createBill(data) {
  try {
    const user = await getAuthenticatedUser();
    const input = billInputSchema.parse(data ?? {});

    const bill = await db.bill.create({
      data: {
        name: input.name,
        amount: input.amount,
        currency: user.baseCurrency || "USD",
        dueDate: input.dueDate,
        recurringInterval: input.recurringInterval || null,
        status: "PENDING",
        userId: user.id,
      },
    });

    revalidatePath("/dashboard");
    revalidatePath("/calendar");

    return {
      success: true,
      data: serializeBill(bill),
    };
  } catch (error) {
    console.error("Bill creation failed:", error);

    return {
      success: false,
      error: error.message || "Could not create bill.",
    };
  }
}

export async function getUpcomingBills() {
  const user = await getAuthenticatedUser();

  const today = new Date();
  const todayStart = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );

  const throughDate = new Date(todayStart);
  throughDate.setDate(throughDate.getDate() + 30);

  const bills = await db.bill.findMany({
    where: {
      userId: user.id,
      isActive: true,
      status: "PENDING",
      dueDate: { lte: throughDate },
    },
    orderBy: [
      { dueDate: "asc" },
      { createdAt: "asc" },
    ],
    take: 20,
  });

  return bills.map((bill) => ({
    ...serializeBill(bill),
    isOverdue: bill.dueDate < todayStart,
  }));
}

export async function updateBill(id, data) {
  try {
    const user = await getAuthenticatedUser();
    const safeId = billIdSchema.parse(id);
    const input = billInputSchema.parse(data ?? {});

    const existingBill = await db.bill.findFirst({
      where: {
        id: safeId,
        userId: user.id,
      },
      select: {
        currency: true,
        updatedAt: true,
      },
    });

    if (!existingBill) {
      throw new Error("Bill not found.");
    }

    const result = await db.bill.updateMany({
      where: {
        id: safeId,
        userId: user.id,
        updatedAt: existingBill.updatedAt,
      },
      data: {
        name: input.name,
        amount: input.amount,
        currency: existingBill.currency,
        dueDate: input.dueDate,
        recurringInterval: input.recurringInterval || null,
        status: "PENDING",
        isActive: true,
        lastPaidAt: null,
        lastReminderSentAt: null,
      },
    });

    if (result.count !== 1) {
      throw new Error(
        "This bill was modified elsewhere. Refresh and try again."
      );
    }

    revalidatePath("/dashboard");
    revalidatePath("/calendar");

    return { success: true };
  } catch (error) {
    console.error("Bill update failed:", error);

    return {
      success: false,
      error: error.message || "Could not update bill.",
    };
  }
}

export async function markBillPaid(id, note) {
  try {
    const user = await getAuthenticatedUser();
    const safeId = billIdSchema.parse(id);

    const safeNote = z
      .string()
      .trim()
      .max(200)
      .optional()
      .nullable()
      .parse(note);

    const now = new Date();

    const payment = await db.$transaction(async (tx) => {
      const bill = await tx.bill.findFirst({
        where: {
          id: safeId,
          userId: user.id,
          isActive: true,
          status: "PENDING",
        },
      });

      if (!bill) {
        throw new Error(
          "Bill not found or already marked as paid."
        );
      }

      const concurrencyGuard = {
        id: safeId,
        userId: user.id,
        isActive: true,
        status: "PENDING",
        dueDate: bill.dueDate,
        recurringInterval: bill.recurringInterval,
        updatedAt: bill.updatedAt,
      };

      let updateResult;

      if (bill.recurringInterval) {
        const nextDueDate = addRecurringInterval(
          bill.dueDate,
          bill.recurringInterval
        );

        updateResult = await tx.bill.updateMany({
          where: concurrencyGuard,
          data: {
            dueDate: nextDueDate,
            lastPaidAt: now,
            lastReminderSentAt: null,
          },
        });
      } else {
        updateResult = await tx.bill.updateMany({
          where: concurrencyGuard,
          data: {
            status: "PAID",
            lastPaidAt: now,
          },
        });
      }

      if (updateResult.count !== 1) {
        throw new Error(
          "This bill was modified or already paid. Refresh and try again."
        );
      }

      // Payment history is written in the same transaction
      // as the bill update, preventing an orphan payment.
      return tx.billPayment.create({
        data: {
          billId: bill.id,
          userId: user.id,
          amount: bill.amount,
          currency: bill.currency,
          paidAt: now,
          note: safeNote || null,
        },
      });
    });

    revalidatePath("/dashboard");
    revalidatePath("/calendar");

    return {
      success: true,
      payment: {
        ...payment,
        amount: Number(payment.amount),
      },
    };
  } catch (error) {
    console.error("Mark bill paid failed:", error);

    return {
      success: false,
      error: error.message || "Could not update bill.",
    };
  }
}

export async function deleteBill(id) {
  try {
    const user = await getAuthenticatedUser();
    const safeId = billIdSchema.parse(id);

    const result = await db.bill.deleteMany({
      where: {
        id: safeId,
        userId: user.id,
      },
    });

    if (result.count === 0) {
      throw new Error("Bill not found.");
    }

    revalidatePath("/dashboard");
    revalidatePath("/calendar");

    return { success: true };
  } catch (error) {
    console.error("Bill deletion failed:", error);

    return {
      success: false,
      error: error.message || "Could not delete bill.",
    };
  }
}
