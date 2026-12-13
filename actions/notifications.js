
"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const preferenceSchema = z.object({
  inAppEnabled: z.boolean().optional(),
  budgetAlerts: z.boolean().optional(),
  billReminders: z.boolean().optional(),
  recurringReminders: z.boolean().optional(),
  debtReminders: z.boolean().optional(),
  savingsMilestones: z.boolean().optional(),
  daysAhead: z.coerce.number().int().min(1).max(14).optional(),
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

async function getOrCreatePreferences(userId) {
  return db.notificationPreference.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}

export async function getNotificationsPageData() {
  const user = await getAuthenticatedUser();

  const [preferences, notifications, unreadCount] =
    await Promise.all([
      getOrCreatePreferences(user.id),

      db.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),

      db.notification.count({
        where: {
          userId: user.id,
          readAt: null,
        },
      }),
    ]);

  return {
    preferences,
    notifications,
    unreadCount,
  };
}

export async function updateNotificationPreferences(data) {
  const user = await getAuthenticatedUser();
  const input = preferenceSchema.parse(data ?? {});

  const preferences =
    await db.notificationPreference.upsert({
      where: { userId: user.id },
      update: input,
      create: {
        userId: user.id,
        ...input,
      },
    });

  revalidatePath("/notifications");

  return {
    success: true,
    preferences,
  };
}

export async function markNotificationRead(id) {
  const user = await getAuthenticatedUser();
  const safeId = z.string().uuid().parse(id);

  const result = await db.notification.updateMany({
    where: {
      id: safeId,
      userId: user.id,
      readAt: null,
    },
    data: {
      readAt: new Date(),
    },
  });

  revalidatePath("/notifications");

  return {
    success: true,
    updated: result.count,
  };
}

export async function markNotificationUnread(id) {
  const user = await getAuthenticatedUser();
  const safeId = z.string().uuid().parse(id);

  const result = await db.notification.updateMany({
    where: {
      id: safeId,
      userId: user.id,
    },
    data: {
      readAt: null,
    },
  });

  revalidatePath("/notifications");

  return {
    success: true,
    updated: result.count,
  };
}

export async function markAllNotificationsRead() {
  const user = await getAuthenticatedUser();

  const result = await db.notification.updateMany({
    where: {
      userId: user.id,
      readAt: null,
    },
    data: {
      readAt: new Date(),
    },
  });

  revalidatePath("/notifications");

  return {
    success: true,
    updated: result.count,
  };
}

export async function deleteNotification(id) {
  const user = await getAuthenticatedUser();
  const safeId = z.string().uuid().parse(id);

  const result = await db.notification.deleteMany({
    where: {
      id: safeId,
      userId: user.id,
    },
  });

  if (result.count === 0) {
    throw new Error("Notification not found.");
  }

  revalidatePath("/notifications");

  return { success: true };
}
