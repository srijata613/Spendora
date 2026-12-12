"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/lib/prisma";

const accountIdSchema = z.string().uuid();

const accountDetailsSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    type: z.enum(["CURRENT", "SAVINGS"]),
    currency: z.enum(["USD", "INR", "EUR", "GBP"]),
  })
  .strict();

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

function revalidateAccountPaths(accountId) {
  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  revalidatePath(`/account/${accountId}`);
}

/**
 * Return account membership information for the current user.
 * Account.userId is the source of truth for ownership. AccountMember rows
 * provide the consistent OWNER/MEMBER roster used by the sharing UI.
 */
export async function getAccountManagementContext(accountId) {
  const user = await getAuthenticatedUser();
  const safeAccountId = accountIdSchema.parse(accountId);

  const account = await db.account.findFirst({
    where: {
      id: safeAccountId,
      OR: [
        { userId: user.id },
        {
          members: {
            some: {
              userId: user.id,
              role: { in: ["OWNER", "MEMBER"] },
            },
          },
        },
      ],
    },
    select: {
      id: true,
      userId: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          imageUrl: true,
        },
      },
      members: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          role: true,
          createdAt: true,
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
    },
  });

  if (!account) {
    return null;
  }

  const isOwner = account.userId === user.id;
  const currentMembership = account.members.find(
    (member) => member.user.id === user.id
  );

  return {
    currentUserId: user.id,
    currentUserRole: isOwner ? "OWNER" : currentMembership?.role || null,
    isOwner,
    owner: account.user,
    members: account.members,
  };
}

/**
 * Only the account owner can edit its details.
 *
 * Currency can only be changed when the account has no transaction history
 * and its balance is zero. This avoids reinterpreting an existing monetary
 * amount in a different currency.
 */
export async function updateAccountDetails(accountId, data) {
  try {
    const user = await getAuthenticatedUser();
    const safeAccountId = accountIdSchema.parse(accountId);
    const input = accountDetailsSchema.parse(data ?? {});

    const account = await db.$transaction(async (tx) => {
      const existing = await tx.account.findFirst({
        where: {
          id: safeAccountId,
          userId: user.id,
        },
        select: {
          id: true,
          currency: true,
          balance: true,
          _count: {
            select: {
              transactions: true,
            },
          },
        },
      });

      if (!existing) {
        throw new Error(
          "Account not found or you do not have permission to edit it."
        );
      }

      const currencyChanged = input.currency !== existing.currency;
      const hasBalance =
        Math.abs(Number(existing.balance)) > 0.000001;
      const hasTransactions = existing._count.transactions > 0;

      if (currencyChanged && (hasBalance || hasTransactions)) {
        throw new Error(
          "Currency cannot be changed after an account has a balance or transaction history."
        );
      }

      return tx.account.update({
        where: { id: existing.id },
        data: {
          name: input.name,
          type: input.type,
          currency: input.currency,
        },
        select: {
          id: true,
          name: true,
          type: true,
          currency: true,
          balance: true,
          isDefault: true,
        },
      });
    });

    revalidateAccountPaths(safeAccountId);

    return {
      success: true,
      data: {
        ...account,
        balance: Number(account.balance),
      },
    };
  } catch (error) {
    console.error("Account update failed:", error);

    return {
      success: false,
      error: error.message || "Could not update this account.",
    };
  }
}

/**
 * Remove a MEMBER from an account.
 * Only the account owner can do this. The OWNER membership is immutable
 * through this action; ownership changes require a separate transfer flow.
 */
export async function removeAccountMember(accountId, memberUserId) {
  const user = await getAuthenticatedUser();
  const safeAccountId = accountIdSchema.parse(accountId);
  const safeMemberUserId = accountIdSchema.parse(memberUserId);

  if (safeMemberUserId === user.id) {
    throw new Error(
      "You cannot remove your own membership. Use Leave account if you are a member."
    );
  }

  await db.$transaction(async (tx) => {
    const account = await tx.account.findFirst({
      where: {
        id: safeAccountId,
        userId: user.id,
      },
      select: { id: true },
    });

    if (!account) {
      throw new Error(
        "Account not found or you do not have permission to manage its members."
      );
    }

    const membership = await tx.accountMember.findUnique({
      where: {
        accountId_userId: {
          accountId: safeAccountId,
          userId: safeMemberUserId,
        },
      },
      select: {
        id: true,
        role: true,
      },
    });

    if (!membership || membership.role !== "MEMBER") {
      throw new Error("This member cannot be removed from the account.");
    }

    await tx.accountMember.delete({
      where: { id: membership.id },
    });
  });

  revalidateAccountPaths(safeAccountId);

  return { success: true };
}

/**
 * Allow a MEMBER to leave an account. The account owner cannot leave their
 * own account because Account.userId is the authoritative owner reference.
 */
export async function leaveSharedAccount(accountId) {
  const user = await getAuthenticatedUser();
  const safeAccountId = accountIdSchema.parse(accountId);

  await db.$transaction(async (tx) => {
    const account = await tx.account.findUnique({
      where: { id: safeAccountId },
      select: {
        id: true,
        userId: true,
      },
    });

    if (!account) {
      throw new Error("Shared account not found.");
    }

    if (account.userId === user.id) {
      throw new Error("The account owner cannot leave their own account.");
    }

    const membership = await tx.accountMember.findUnique({
      where: {
        accountId_userId: {
          accountId: safeAccountId,
          userId: user.id,
        },
      },
      select: {
        id: true,
        role: true,
      },
    });

    if (!membership || membership.role !== "MEMBER") {
      throw new Error("You do not have access to this shared account.");
    }

    await tx.accountMember.delete({
      where: { id: membership.id },
    });
  });

  revalidateAccountPaths(safeAccountId);

  return { success: true };
}