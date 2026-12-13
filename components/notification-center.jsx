
"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  CalendarClock,
  Wallet,
  PiggyBank,
  CreditCard,
  Repeat,
} from "lucide-react";

import {
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationUnread,
  updateNotificationPreferences,
} from "@/actions/notifications";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const preferenceOptions = [
  {
    key: "budgetAlerts",
    label: "Budget alerts",
    description: "Monthly budget threshold and overspending.",
  },
  {
    key: "billReminders",
    label: "Bill reminders",
    description: "Upcoming and overdue bills.",
  },
  {
    key: "recurringReminders",
    label: "Recurring payment reminders",
    description: "Recurring income and expenses.",
  },
  {
    key: "debtReminders",
    label: "Debt repayment reminders",
    description: "Configured monthly debt due dates.",
  },
  {
    key: "savingsMilestones",
    label: "Savings milestones",
    description: "Goal progress and contribution reminders.",
  },
];

function getNotificationIcon(type) {
  if (type.startsWith("BILL")) return CalendarClock;
  if (type.startsWith("BUDGET")) return Wallet;
  if (type.startsWith("DEBT")) return CreditCard;
  if (type.startsWith("SAVINGS")) return PiggyBank;
  if (type.startsWith("RECURRING")) return Repeat;
  return Bell;
}

function formatNotificationDate(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function NotificationCenter({
  initialNotifications = [],
  initialUnreadCount = 0,
  initialPreferences,
}) {
  const router = useRouter();

  const [notifications, setNotifications] = useState(
    initialNotifications
  );

  const [unreadCount, setUnreadCount] = useState(
    initialUnreadCount
  );

  const [preferences, setPreferences] = useState(
    initialPreferences
  );

  const [savingPreference, setSavingPreference] =
    useState(false);

  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  async function savePreference(key, value) {
    if (savingPreference) return;

    const previous = preferences;

    const updated = {
      ...preferences,
      [key]: value,
    };

    setPreferences(updated);
    setSavingPreference(true);

    try {
      const result =
        await updateNotificationPreferences({
          [key]: value,
        });

      if (!result?.success) {
        throw new Error("Could not save preferences.");
      }

      setPreferences(result.preferences);
      toast.success("Notification preferences saved.");
      router.refresh();
    } catch (error) {
      setPreferences(previous);
      toast.error(
        error.message || "Could not save preferences."
      );
    } finally {
      setSavingPreference(false);
    }
  }

  async function handleRead(notification) {
    if (busyId) return;

    setBusyId(notification.id);

    try {
      if (notification.readAt) {
        await markNotificationUnread(notification.id);

        setNotifications((current) =>
          current.map((item) =>
            item.id === notification.id
              ? { ...item, readAt: null }
              : item
          )
        );

        setUnreadCount((count) => count + 1);
      } else {
        await markNotificationRead(notification.id);

        setNotifications((current) =>
          current.map((item) =>
            item.id === notification.id
              ? { ...item, readAt: new Date().toISOString() }
              : item
          )
        );

        setUnreadCount((count) => Math.max(0, count - 1));
      }

      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not update notification."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    if (markingAll || unreadCount === 0) return;

    setMarkingAll(true);

    try {
      await markAllNotificationsRead();

      setNotifications((current) =>
        current.map((item) => ({
          ...item,
          readAt:
            item.readAt || new Date().toISOString(),
        }))
      );

      setUnreadCount(0);
      toast.success("All notifications marked as read.");
      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not update notifications."
      );
    } finally {
      setMarkingAll(false);
    }
  }

  async function handleDelete(id) {
    if (busyId) return;

    setBusyId(id);

    try {
      const item = notifications.find(
        (notification) => notification.id === id
      );

      await deleteNotification(id);

      setNotifications((current) =>
        current.filter((notification) => notification.id !== id)
      );

      if (item && !item.readAt) {
        setUnreadCount((count) => Math.max(0, count - 1));
      }

      toast.success("Notification removed.");
      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not delete notification."
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle>Notifications</CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              {unreadCount} unread · {notifications.length} recent
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleMarkAllRead}
            disabled={markingAll || unreadCount === 0}
          >
            <CheckCheck className="mr-2 h-4 w-4" />
            Mark all read
          </Button>
        </CardHeader>

        <CardContent className="space-y-3">
          {notifications.length === 0 ? (
            <div className="py-12 text-center">
              <Bell className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
              <p className="font-medium">
                You&apos;re all caught up
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Financial reminders and milestones will appear here.
              </p>
            </div>
          ) : (
            notifications.map((notification) => {
              const Icon = getNotificationIcon(
                notification.type
              );

              return (
                <div
                  key={notification.id}
                  className={`flex gap-3 rounded-xl border p-3 ${
                    notification.readAt
                      ? "bg-background"
                      : "border-primary/30 bg-primary/5"
                  }`}
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <Icon className="h-4 w-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    {notification.href ? (
                      <Link
                        href={notification.href}
                        className="font-medium hover:underline"
                      >
                        {notification.title}
                      </Link>
                    ) : (
                      <p className="font-medium">
                        {notification.title}
                      </p>
                    )}

                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                      {notification.message}
                    </p>

                    <p className="mt-2 text-xs text-muted-foreground">
                      {formatNotificationDate(
                        notification.createdAt
                      )}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={
                        notification.readAt
                          ? "Mark unread"
                          : "Mark read"
                      }
                      disabled={busyId === notification.id}
                      onClick={() => handleRead(notification)}
                    >
                      <Check className="h-4 w-4" />
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Delete notification"
                      disabled={busyId === notification.id}
                      onClick={() =>
                        handleDelete(notification.id)
                      }
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Notification preferences</CardTitle>
          <p className="text-xs text-muted-foreground">
            Choose which financial reminders Spendora creates.
          </p>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">
                In-app notifications
              </p>
              <p className="text-xs text-muted-foreground">
                Enable or pause all in-app alerts.
              </p>
            </div>

            <Switch
              checked={preferences.inAppEnabled}
              onCheckedChange={(value) =>
                savePreference("inAppEnabled", value)
              }
              disabled={savingPreference}
            />
          </div>

          <div className="space-y-4 border-t pt-4">
            {preferenceOptions.map((option) => (
              <div
                key={option.key}
                className="flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {option.label}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {option.description}
                  </p>
                </div>

                <Switch
                  checked={preferences[option.key]}
                  onCheckedChange={(value) =>
                    savePreference(option.key, value)
                  }
                  disabled={
                    savingPreference ||
                    !preferences.inAppEnabled
                  }
                />
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t pt-4">
            <label
              htmlFor="notification-days-ahead"
              className="text-sm font-medium"
            >
              Reminder lead time
            </label>

            <p className="text-xs text-muted-foreground">
              How early should upcoming bill, recurring and debt reminders appear?
            </p>

            <div className="flex items-center gap-2">
              <Input
                id="notification-days-ahead"
                type="number"
                min="1"
                max="14"
                value={preferences.daysAhead}
                disabled={savingPreference}
                onChange={(event) =>
                  setPreferences((current) => ({
                    ...current,
                    daysAhead: event.target.value,
                  }))
                }
                className="w-20"
              />

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={savingPreference}
                onClick={() =>
                  savePreference(
                    "daysAhead",
                    Math.min(
                      14,
                      Math.max(
                        1,
                        Number(preferences.daysAhead) || 3
                      )
                    )
                  )
                }
              >
                Save
              </Button>

              <span className="text-sm text-muted-foreground">
                days
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}