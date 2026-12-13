
import "server-only";

import { db } from "@/lib/prisma";

export async function createInAppNotification({
  userId,
  type,
  title,
  message,
  href,
  dedupeKey,
}) {
  if (
    !userId ||
    !type ||
    !title ||
    !message ||
    !dedupeKey
  ) {
    throw new Error("Notification data is incomplete.");
  }

  return db.notification.upsert({
    where: {
      userId_dedupeKey: {
        userId,
        dedupeKey,
      },
    },
    update: {
      title,
      message,
      href: href || null,
    },
    create: {
      userId,
      type,
      title,
      message,
      href: href || null,
      dedupeKey,
    },
  });
}
