"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const serializeDecimal = (obj) => {
  if (!obj) return obj;

  const serialized = { ...obj };

  if (obj.balance !== undefined && obj.balance !== null) {
    serialized.balance = Number(obj.balance);
  }

  if (obj.amount !== undefined && obj.amount !== null) {
    serialized.amount = Number(obj.amount);
  }

  return serialized;
};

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

const canAccessAccountWhere = (accountId, userId) => ({
  id: accountId,
  OR: [
    { userId },
    {
      members: {
        some: { userId },
      },
    },
  ],
});

export async function getAccountWithTransactions(accountId) {
  const user = await getAuthenticatedUser();

  const safeAccountId = z.string().uuid().parse(accountId);

  const account = await db.account.findFirst({
    where: canAccessAccountWhere(safeAccountId, user.id),
    include: {
      transactions: {
        orderBy: { date: "desc" },
      },
      members: {
        select: {
          id: true,
          role: true,
          user: {
            select: {
              id: true,
              name: true,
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

  if (!account) return null;

  return {
    ...serializeDecimal(account),
    transactions: account.transactions.map(serializeDecimal),
  };
}

export async function bulkDeleteTransactions(transactionIds) {
  const user = await getAuthenticatedUser();

  const ids = z
    .array(z.string().uuid())
    .min(1)
    .max(100)
    .parse(transactionIds);

  const uniqueIds = [...new Set(ids)];

  try {
    const deletedAccountIds = await db.$transaction(async (tx) => {
      const transactions = await tx.transaction.findMany({
        where: {
          id: { in: uniqueIds },
          userId: user.id,
        },
        select: {
          id: true,
          accountId: true,
          type: true,
          amount: true,
        },
      });

      if (transactions.length === 0) return [];

      const balanceChangesInCents = new Map();

      for (const transaction of transactions) {
        const cents = Math.round(
          Number(transaction.amount) * 100
        );

        const reversal =
          transaction.type === "EXPENSE" ? cents : -cents;

        balanceChangesInCents.set(
          transaction.accountId,
          (balanceChangesInCents.get(transaction.accountId) || 0)
            + reversal
        );
      }

      for (const [accountId, cents] of balanceChangesInCents.entries()) {
        const accessibleAccount = await tx.account.findFirst({
          where: canAccessAccountWhere(accountId, user.id),
          select: { id: true },
        });

        if (!accessibleAccount) {
          throw new Error(
            "You no longer have access to one of these accounts."
          );
        }

        await tx.account.update({
          where: { id: accountId },
          data: {
            balance: {
              increment: cents / 100,
            },
          },
        });
      }

      await tx.transaction.deleteMany({
        where: {
          id: {
            in: transactions.map((item) => item.id),
          },
          userId: user.id,
        },
      });

      return [...balanceChangesInCents.keys()];
    });

    revalidatePath("/dashboard");

    for (const accountId of deletedAccountIds) {
      revalidatePath(`/account/${accountId}`);
    }

    return { success: true };
  } catch (error) {
    console.error("Bulk transaction deletion failed:", error);

    return {
      success: false,
      error: error.message || "Could not delete transactions.",
    };
  }
}

export async function updateDefaultAccount(accountId) {
  const user = await getAuthenticatedUser();

  const safeAccountId = z.string().uuid().parse(accountId);

  try {
    const account = await db.$transaction(async (tx) => {
      const ownedAccount = await tx.account.findFirst({
        where: {
          id: safeAccountId,
          userId: user.id,
        },
        select: { id: true },
      });

      if (!ownedAccount) {
        throw new Error(
          "Account not found or you do not have permission to change its default status."
        );
      }

      await tx.account.updateMany({
        where: {
          userId: user.id,
          isDefault: true,
        },
        data: {
          isDefault: false,
        },
      });

      return tx.account.update({
        where: { id: ownedAccount.id },
        data: { isDefault: true },
      });
    });

    revalidatePath("/dashboard");

    return {
      success: true,
      data: serializeDecimal(account),
    };
  } catch (error) {
    console.error("Default account update failed:", error);

    return {
      success: false,
      error: error.message || "Could not update the default account.",
    };
  }
}