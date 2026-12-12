"use server";

import { db } from "@/lib/prisma";
import { getOrCreateUser } from "@/actions/dashboard";

/**
 * Fetch accounts visible to the authenticated user for the transaction form.
 * Unlike getUserAccounts(), this action does not convert database failures into
 * an empty array. That distinction matters because an empty state must mean
 * that the user really has no accessible accounts.
 */
export async function getTransactionAccounts() {
  const user = await getOrCreateUser();

  const accounts = await db.account.findMany({
    where: {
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
    orderBy: [
      { isDefault: "desc" },
      { createdAt: "desc" },
    ],
    select: {
      id: true,
      name: true,
      type: true,
      balance: true,
      currency: true,
      isDefault: true,
      userId: true,
      members: {
        where: { userId: user.id },
        select: { role: true },
      },
    },
  });

  return accounts.map((account) => ({
    id: account.id,
    name: account.name,
    type: account.type,
    balance: Number(account.balance),
    currency: account.currency || "USD",
    // A shared account's default flag belongs to its owner, not this user.
    isDefault: account.userId === user.id && account.isDefault,
    isShared: account.userId !== user.id,
    memberRole: account.members[0]?.role || null,
  }));
}