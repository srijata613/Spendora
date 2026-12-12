"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const inviteSchema = z.object({
  accountId: z.string().uuid(),
  email: z.string().trim().email().max(254),
});

export async function inviteMember(accountId, email) {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const input = inviteSchema.parse({
    accountId,
    email,
  });

  const normalizedEmail = input.email.toLowerCase();

  const user = await db.user.findUnique({
    where: { clerkUserId: userId },
    select: { id: true },
  });

  if (!user) {
    throw new Error("User not found");
  }

  try {
    await db.$transaction(async (tx) => {
      const ownedAccount = await tx.account.findFirst({
        where: {
          id: input.accountId,
          userId: user.id,
        },
        select: { id: true },
      });

      if (!ownedAccount) {
        throw new Error(
          "Only the account owner can add members."
        );
      }

      const invitedUser = await tx.user.findFirst({
        where: {
          email: {
            equals: normalizedEmail,
            mode: "insensitive",
          },
        },
        select: { id: true },
      });

      if (!invitedUser) {
        throw new Error(
          "No Spendora account was found with that email address. The person must create a Spendora account first."
        );
      }

      if (invitedUser.id === user.id) {
        throw new Error("You already own this account.");
      }

      const existingMembership = await tx.accountMember.findUnique({
        where: {
          accountId_userId: {
            accountId: input.accountId,
            userId: invitedUser.id,
          },
        },
        select: { id: true },
      });

      if (existingMembership) {
        throw new Error(
          "This person already has access to the account."
        );
      }

      await tx.accountMember.create({
        data: {
          accountId: input.accountId,
          userId: invitedUser.id,
          role: "MEMBER",
        },
      });
    });
  } catch (error) {
    if (error.code === "P2002") {
      throw new Error(
        "This person already has access to the account."
      );
    }

    throw error;
  }

  revalidatePath("/dashboard");
  revalidatePath(`/account/${input.accountId}`);

  return { success: true };
}