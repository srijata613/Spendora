"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const accountIdSchema = z.string().uuid();

export async function deleteAccount(accountId) {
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

  const ownedAccount = await db.account.findFirst({
    where: {
      id: safeAccountId,
      userId: user.id,
    },
    select: { id: true },
  });

  if (!ownedAccount) {
    throw new Error(
      "Account not found or you do not have permission to delete it."
    );
  }

  await db.account.delete({
    where: { id: ownedAccount.id },
  });

  revalidatePath("/dashboard");

  return { success: true };
}