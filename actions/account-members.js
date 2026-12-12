"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const inviteSchema = z.object({
  accountId: z.string().uuid(),
  email: z.string().trim().email().max(254),
});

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

/**
 * Add an existing Spendora user to an account as a MEMBER.
 * Only the account owner may grant access. Adding a member grants immediate
 * access; pending email invitations are not part of this implementation.
 */
export async function inviteMember(accountId, email) {
  try {
    const user = await getAuthenticatedUser();

    const input = inviteSchema.parse({
      accountId,
      email,
    });

    const normalizedEmail = input.email.toLowerCase();

    await db.$transaction(async (tx) => {
      const ownedAccount = await tx.account.findFirst({
        where: {
          id: input.accountId,
          userId: user.id,
        },
        select: { id: true },
      });

      if (!ownedAccount) {
        throw new Error("Only the account owner can add members.");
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
        throw new Error("This person already has access to the account.");
      }

      await tx.accountMember.create({
        data: {
          accountId: input.accountId,
          userId: invitedUser.id,
          role: "MEMBER",
        },
      });
    });

    revalidatePath("/dashboard");
    revalidatePath("/transactions");
    revalidatePath(`/account/${input.accountId}`);

    return { success: true };
  } catch (error) {
    if (error.code === "P2002") {
      return {
        success: false,
        message: "This person already has access to the account.",
      };
    }

    console.error("Add account member failed:", error);

    return {
      success: false,
      message: error.message || "Could not add this member.",
    };
  }
}