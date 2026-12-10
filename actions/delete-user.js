
"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";

export async function deleteUserAccount() {
  const { userId: clerkUserId } = await auth();

  if (!clerkUserId) {
    throw new Error("Unauthorized");
  }

  const deletion = await db.$transaction(
    async (tx) => {
      const user = await tx.user.findUnique({
        where: { clerkUserId },
        select: { id: true },
      });

      const existingRequest =
        await tx.accountDeletionRequest.findUnique({
          where: { clerkUserId },
          select: { id: true },
        });

      // A repeated request remains safe if financial data
      // was already deleted and Clerk cleanup is still pending.
      if (!user) {
        if (existingRequest) {
          return {
            requestId: existingRequest.id,
            dataDeleted: true,
          };
        }

        throw new Error("User not found.");
      }

      const deletionRequest =
        existingRequest ||
        await tx.accountDeletionRequest.create({
          data: {
            clerkUserId,
          },
        });

      // Related financial records are deleted through the
      // existing User cascading relationships.
      await tx.user.delete({
        where: { id: user.id },
      });

      return {
        requestId: deletionRequest.id,
        dataDeleted: true,
      };
    },
    {
      isolationLevel: "Serializable",
    }
  );

  return {
    success: true,
    dataDeleted: deletion.dataDeleted,
    authenticationCleanupPending: true,
  };
}
