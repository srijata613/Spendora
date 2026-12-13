export const dynamic = "force-dynamic";

import { getNotificationsPageData } from "@/actions/notifications";
import NotificationCenter from "@/components/notification-center";

export const metadata = {
  title: "Notifications",
};

export default async function NotificationsPage() {
  const data = await getNotificationsPageData();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Notification Center
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          Keep track of bills, budgets, recurring payments and
          savings milestones.
        </p>
      </div>

      <NotificationCenter
        initialNotifications={data.notifications}
        initialUnreadCount={data.unreadCount}
        initialPreferences={data.preferences}
      />
    </div>
  );
}