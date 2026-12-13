
import { inngest } from "./client";
import { db } from "@/lib/prisma";
import { createInAppNotification } from "@/lib/p2-notifications";
import {
  convertAmount,
  getExchangeRatesToBase,
} from "@/lib/currency";
import {
  createNetWorthSnapshotForUser,
} from "@/lib/net-worth-service";

function utcStartOfDay(value = new Date()) {
  return new Date(
    Date.UTC(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate()
    )
  );
}

function addDays(value, days) {
  const date = new Date(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

function monthKey(value) {
  return `${value.getUTCFullYear()}-${String(
    value.getUTCMonth() + 1
  ).padStart(2, "0")}`;
}

function dueDayForMonth(year, month, day) {
  const lastDay = new Date(
    Date.UTC(year, month + 1, 0)
  ).getUTCDate();

  return new Date(
    Date.UTC(
      year,
      month,
      Math.min(day, lastDay),
      12
    )
  );
}

function advanceSavingsDate(value, frequency) {
  const date = new Date(value);

  if (frequency === "WEEKLY") {
    date.setUTCDate(date.getUTCDate() + 7);
    return date;
  }

  if (frequency === "MONTHLY") {
    const day = date.getUTCDate();

    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + 1);

    const lastDay = new Date(
      Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth() + 1,
        0
      )
    ).getUTCDate();

    date.setUTCDate(Math.min(day, lastDay));
    return date;
  }

  return null;
}

function withinRange(date, start, end) {
  return date >= start && date <= end;
}

async function notify({
  userId,
  type,
  title,
  message,
  href,
  dedupeKey,
}) {
  await createInAppNotification({
    userId,
    type,
    title,
    message,
    href,
    dedupeKey,
  });
}

export const generateP2FinancialNotifications =
  inngest.createFunction(
    {
      id: "generate-p2-financial-notifications",
      name: "Generate P2 Financial Notifications",
      triggers: [{ cron: "0 8 * * *" }],
    },
    async ({ step }) => {
      return step.run(
        "generate-deduplicated-financial-reminders",
        async () => {
          const users = await db.user.findMany({
            select: {
              id: true,
              baseCurrency: true,
              notificationPreference: true,
            },
          });

          const today = utcStartOfDay();
          const created = {
            bills: 0,
            budgets: 0,
            recurring: 0,
            debts: 0,
            savings: 0,
            skippedUsers: 0,
          };

          for (const user of users) {
            const preferences =
              user.notificationPreference;

            // No preference record means default preferences:
            // in-app reminders enabled, three days ahead.
            const config = {
              inAppEnabled:
                preferences?.inAppEnabled ?? true,
              billReminders:
                preferences?.billReminders ?? true,
              budgetAlerts:
                preferences?.budgetAlerts ?? true,
              recurringReminders:
                preferences?.recurringReminders ?? true,
              debtReminders:
                preferences?.debtReminders ?? true,
              savingsMilestones:
                preferences?.savingsMilestones ?? true,
              daysAhead: Math.min(
                14,
                Math.max(
                  1,
                  preferences?.daysAhead ?? 3
                )
              ),
            };

            if (!config.inAppEnabled) {
              created.skippedUsers += 1;
              continue;
            }

            const horizon = addDays(
              today,
              config.daysAhead
            );

            const baseCurrency =
              user.baseCurrency || "USD";

            // ------------------------------------------------
            // BILLS
            // ------------------------------------------------

            if (config.billReminders) {
              const bills = await db.bill.findMany({
                where: {
                  userId: user.id,
                  isActive: true,
                  status: "PENDING",
                  dueDate: { lte: horizon },
                },
                select: {
                  id: true,
                  name: true,
                  amount: true,
                  currency: true,
                  dueDate: true,
                },
              });

              for (const bill of bills) {
                const dateKey = bill.dueDate
                  .toISOString()
                  .slice(0, 10);

                const overdue =
                  bill.dueDate < today;

                await notify({
                  userId: user.id,
                  type: overdue ? "BILL_OVERDUE" : "BILL_DUE",
                  title: overdue
                    ? `${bill.name} is overdue`
                    : `${bill.name} is due soon`,
                  message: `${bill.name} · ${Number(bill.amount).toFixed(2)} ${bill.currency}`,
                  href: `/calendar?month=${dateKey.slice(0, 7)}`,
                  dedupeKey: `bill:${bill.id}:${dateKey}`,
                });

                created.bills += 1;
              }
            }

            // ------------------------------------------------
            // RECURRING TRANSACTIONS / SUBSCRIPTIONS
            // ------------------------------------------------

            if (config.recurringReminders) {
              const recurring =
                await db.transaction.findMany({
                  where: {
                    userId: user.id,
                    isRecurring: true,
                    status: "COMPLETED",
                    nextRecurringDate: {
                      not: null,
                      lte: horizon,
                    },
                  },
                  include: {
                    account: {
                      select: {
                        currency: true,
                      },
                    },
                  },
                });

              for (const item of recurring) {
                const dueDate =
                  item.nextRecurringDate;

                if (!dueDate) continue;

                const dateKey = dueDate
                  .toISOString()
                  .slice(0, 10);

                await notify({
                  userId: user.id,
                  type: "RECURRING_DUE",
                  title:
                    item.type === "INCOME"
                      ? "Recurring income expected"
                      : "Recurring payment coming up",
                  message: `${item.description || item.category} · ${Number(item.amount).toFixed(2)} ${item.account.currency}`,
                  href: `/calendar?month=${dateKey.slice(0, 7)}`,
                  dedupeKey: `recurring:${item.id}:${dateKey}`,
                });

                created.recurring += 1;
              }
            }

            // ------------------------------------------------
            // DEBT PAYMENT DUE DAYS
            // ------------------------------------------------

            if (config.debtReminders) {
              const debts = await db.debt.findMany({
                where: {
                  userId: user.id,
                  balance: { gt: 0 },
                  paymentDueDay: { not: null },
                },
                select: {
                  id: true,
                  name: true,
                  minimumPayment: true,
                  currency: true,
                  paymentDueDay: true,
                },
              });

              for (const debt of debts) {
                const currentMonthDate = dueDayForMonth(
                  today.getUTCFullYear(),
                  today.getUTCMonth(),
                  debt.paymentDueDay
                );

                const nextMonthDate = dueDayForMonth(
                  today.getUTCFullYear(),
                  today.getUTCMonth() + 1,
                  debt.paymentDueDay
                );

                for (const dueDate of [
                  currentMonthDate,
                  nextMonthDate,
                ]) {
                  if (
                    !withinRange(
                      dueDate,
                      today,
                      horizon
                    )
                  ) {
                    continue;
                  }

                  const key = monthKey(dueDate);

                  await notify({
                    userId: user.id,
                    type: "DEBT_DUE",
                    title: `${debt.name} payment due`,
                    message: `Your configured minimum payment is ${Number(debt.minimumPayment).toFixed(2)} ${debt.currency}.`,
                    href: "/dashboard#debt-planner",
                    dedupeKey: `debt:${debt.id}:${key}`,
                  });

                  created.debts += 1;
                }
              }
            }

            // ------------------------------------------------
            // SAVINGS GOAL TARGETS AND PLANNED CONTRIBUTIONS
            // ------------------------------------------------

            if (config.savingsMilestones) {
              const goals = await db.savingsGoal.findMany({
                where: {
                  userId: user.id,
                  status: "ACTIVE",
                },
                select: {
                  id: true,
                  name: true,
                  targetDate: true,
                  currency: true,
                  recurringContributionAmount: true,
                  contributionFrequency: true,
                  nextContributionDate: true,
                },
              });

              for (const goal of goals) {
                if (
                  goal.targetDate &&
                  withinRange(
                    utcStartOfDay(goal.targetDate),
                    today,
                    horizon
                  )
                ) {
                  const dateKey = goal.targetDate
                    .toISOString()
                    .slice(0, 10);

                  await notify({
                    userId: user.id,
                    type: "SAVINGS_TARGET",
                    title: `${goal.name} target date is approaching`,
                    message: "Review your savings progress and remaining amount.",
                    href: "/goals",
                    dedupeKey: `goal-target:${goal.id}:${dateKey}`,
                  });

                  created.savings += 1;
                }

                if (
                  goal.recurringContributionAmount &&
                  goal.contributionFrequency &&
                  goal.nextContributionDate
                ) {
                  let dueDate = new Date(
                    goal.nextContributionDate
                  );

                  let guard = 0;

                  while (
                    dueDate < today &&
                    guard < 120
                  ) {
                    dueDate = advanceSavingsDate(
                      dueDate,
                      goal.contributionFrequency
                    );

                    if (!dueDate) break;
                    guard += 1;
                  }

                  if (
                    dueDate &&
                    withinRange(dueDate, today, horizon)
                  ) {
                    const dateKey = dueDate
                      .toISOString()
                      .slice(0, 10);

                    await notify({
                      userId: user.id,
                      type: "SAVINGS_PLAN",
                      title: `${goal.name} contribution reminder`,
                      message: `Your planned contribution is ${Number(goal.recurringContributionAmount).toFixed(2)} ${goal.currency}.`,
                      href: "/goals",
                      dedupeKey: `goal-plan:${goal.id}:${dateKey}`,
                    });

                    created.savings += 1;
                  }
                }
              }
            }

            // ------------------------------------------------
            // MONTHLY BUDGET THRESHOLD
            // ------------------------------------------------

            if (config.budgetAlerts) {
              const budget = await db.budget.findUnique({
                where: {
                  userId: user.id,
                },
              });

              if (budget && Number(budget.amount) > 0) {
                const start = new Date(
                  Date.UTC(
                    today.getUTCFullYear(),
                    today.getUTCMonth(),
                    1
                  )
                );

                const end = new Date(
                  Date.UTC(
                    today.getUTCFullYear(),
                    today.getUTCMonth() + 1,
                    1
                  )
                );

                const expenses =
                  await db.transaction.findMany({
                    where: {
                      userId: user.id,
                      type: "EXPENSE",
                      status: "COMPLETED",
                      date: {
                        gte: start,
                        lt: end,
                      },
                    },
                    include: {
                      account: {
                        select: { currency: true },
                      },
                    },
                  });

                try {
                  const reportingCurrency =
                    budget.currency || baseCurrency;

                  const rateSet =
                    await getExchangeRatesToBase(
                      reportingCurrency,
                      expenses.map(
                        (transaction) =>
                          transaction.account?.currency ||
                          reportingCurrency
                      )
                    );

                  const spent = expenses.reduce(
                    (sum, transaction) => {
                      return (
                        sum +
                        convertAmount(
                          Number(transaction.amount),
                          transaction.account?.currency ||
                            reportingCurrency,
                          reportingCurrency,
                          rateSet
                        )
                      );
                    },
                    0
                  );

                  const limit = Number(budget.amount);
                  const percentage = (spent / limit) * 100;

                  if (percentage >= 80) {
                    await notify({
                      userId: user.id,
                      type: "BUDGET_THRESHOLD",
                      title:
                        percentage >= 100
                          ? "Monthly budget exceeded"
                          : "You've used 80% of your budget",
                      message: `You've used ${percentage.toFixed(1)}% of your ${limit.toFixed(2)} ${reportingCurrency} monthly budget.`,
                      href: "/dashboard",
                      dedupeKey: `budget:${user.id}:${monthKey(today)}:80`,
                    });

                    created.budgets += 1;
                  }
                } catch (error) {
                  // Do not create misleading financial alerts
                  // when currency conversion cannot be verified.
                  console.error(
                    `Budget notification conversion failed for ${user.id}:`,
                    error
                  );
                }
              }
            }
          }

          return {
            usersChecked: users.length,
            ...created,
          };
        }
      );
    }
  );

export const snapshotMonthlyNetWorth =
  inngest.createFunction(
    {
      id: "snapshot-monthly-net-worth",
      name: "Snapshot Monthly Net Worth",
      triggers: [{ cron: "55 23 28-31 * *" }],
    },
    async ({ step }) => {
      const now = new Date();

      const tomorrow = new Date(
        Date.UTC(
          now.getUTCFullYear(),
          now.getUTCMonth(),
          now.getUTCDate() + 1
        )
      );

      // The cron runs on days 28–31. Only snapshot on the
      // actual final day of each month.
      if (
        tomorrow.getUTCMonth() === now.getUTCMonth()
      ) {
        return {
          skipped: true,
          reason: "Not the final day of the month.",
        };
      }

      const users = await step.run(
        "fetch-net-worth-users",
        async () =>
          db.user.findMany({
            select: { id: true },
          })
      );

      let snapshotsCreated = 0;
      let snapshotsFailed = 0;

      for (const user of users) {
        try {
          await step.run(
            `snapshot-net-worth-${user.id}`,
            async () => {
              await createNetWorthSnapshotForUser(
                user.id
              );

              return {
                success: true,
              };
            }
          );

          snapshotsCreated += 1;
        } catch (error) {
          snapshotsFailed += 1;

          console.error(
            `Net worth snapshot failed for user ${user.id}:`,
            error
          );
        }
      }

      return {
        usersProcessed: users.length,
        snapshotsCreated,
        snapshotsFailed,
      };
    }
  );
