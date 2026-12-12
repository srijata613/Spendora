"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const accountIdSchema = z.string().uuid();

export async function deleteAccount(accountId) {
  try {
    const { userId: clerkUserId } = await auth();

    if (!clerkUserId) {
      throw new Error("Unauthorized");
    }

    const safeAccountId = accountIdSchema.parse(accountId);

    const user = await db.user.findUnique({
      where: { clerkUserId },
      select: { id: true },
    });

    if (!user) {
      throw new Error("User not found");
    }

    await db.$transaction(async (tx) => {
      const account = await tx.account.findFirst({
        where: {
          id: safeAccountId,
          userId: user.id,
        },
        select: {
          id: true,
          isDefault: true,
        },
      });

      if (!account) {
        throw new Error(
          "Account not found or you do not have permission to delete it."
        );
      }

      const remainingAccounts = await tx.account.findMany({
        where: {
          userId: user.id,
          id: { not: safeAccountId },
        },
        orderBy: {
          createdAt: "asc",
        },
        select: {
          id: true,
          isDefault: true,
        },
      });

      const anotherDefaultExists = remainingAccounts.some(
        (item) => item.isDefault
      );

      await tx.account.delete({
        where: { id: safeAccountId },
      });

      if (remainingAccounts.length > 0) {
        if (account.isDefault || !anotherDefaultExists) {
          const nextDefault =
            remainingAccounts.find((item) => item.isDefault) ||
            remainingAccounts[0];

          await tx.account.updateMany({
            where: {
              userId: user.id,
              isDefault: true,
            },
            data: {
              isDefault: false,
            },
          });

          await tx.account.update({
            where: { id: nextDefault.id },
            data: { isDefault: true },
          });
        }
      }
    });

    revalidatePath("/dashboard");
    revalidatePath("/transactions");

    return { success: true };
  } catch (error) {
    console.error("Account deletion failed:", error);

    return {
      success: false,
      error: error.message || "Could not delete this account.",
    };
  }
}