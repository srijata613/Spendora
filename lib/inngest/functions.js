
import React from "react";
import { inngest } from "./client";
import { db } from "../prisma";
import { sendEmail } from "@/lib/email/send-email";
import EmailTemplate from "@/emails/templates";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { z } from "zod";

import {
  convertAmount,
  getExchangeRatesToBase,
} from "@/lib/currency";

import { addRecurringInterval } from "@/lib/recurrence";

/* =========================================================
   SHARED HELPERS
========================================================= */

const recurringEventSchema = z.object({
  transactionId: z.string().uuid(),
  userId: z.string().uuid(),
  scheduledFor: z.string().optional(),
  expectedNextRecurringDate: z.string().nullable().optional(),
});

const MAX_RECURRING_EVENTS_PER_RUN = 5000;

function getUtcMonthBounds(referenceDate = new Date()) {
  const start = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      1
    )
  );

  const end = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth() + 1,
      1
    )
  );

  return { start, end };
}

function addSignedBalanceAmount(type, amount) {
  const value = Number(amount);

  if (!Number.isFinite(value)) {
    throw new Error("Invalid transaction amount.");
  }

  const cents = Math.round(
    (value + Number.EPSILON) * 100
  );

  const signedCents =
    type === "EXPENSE" ? -cents : cents;

  return (signedCents / 100).toFixed(2);
}

function getFallbackInsights(stats) {
  const insights = [];

  const income = Number(stats.totalIncome || 0);
  const expenses = Number(stats.totalExpenses || 0);

  if (expenses > income && income > 0) {
    insights.push(
      "Your recorded expenses exceeded your income during this reporting period."
    );
  } else if (income > expenses) {
    const savings = income - expenses;

    insights.push(
      `Your recorded income exceeded expenses by ${savings.toFixed(2)} ${stats.currency}.`
    );
  }

  const categories = Object.entries(stats.byCategory || {})
    .sort((a, b) => b[1] - a[1]);

  if (categories.length > 0) {
    insights.push(
      `${categories[0][0]} was your largest recorded expense category.`
    );
  }

  if (stats.transactionCount === 0) {
    insights.push(
      "There were no completed transactions recorded in this reporting period."
    );
  } else {
    insights.push(
      `You recorded ${stats.transactionCount} completed transactions during this reporting period.`
    );
  }

  return insights.slice(0, 3);
}

function parseDate(value) {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? null
    : date;
}

/* =========================================================
   1. BUDGET ALERTS
========================================================= */

export const checkBudgetAlerts = inngest.createFunction(
  {
    id: "check-budget-alerts",
    name: "Check Budget Alerts",
    triggers: [{ cron: "0 9 * * *" }],
  },
  async ({ step }) => {
    const budgets = await step.run(
      "fetch-user-budgets",
      async () => {
        const records = await db.budget.findMany({
          include: {
            user: {
              select: {
                id: true,
                email: true,
                name: true,
                baseCurrency: true,
              },
            },
          },
        });

        // Return plain JSON-compatible values from durable steps.
        return records.map((budget) => ({
          id: budget.id,
          userId: budget.userId,
          amount: Number(budget.amount),
          currency: budget.currency,
          lastAlertSent:
            budget.lastAlertSent?.toISOString() || null,
          user: {
            id: budget.user.id,
            email: budget.user.email,
            name: budget.user.name,
            baseCurrency: budget.user.baseCurrency,
          },
        }));
      }
    );

    let alertsSent = 0;
    let skipped = 0;

    for (const budget of budgets) {
      const result = await step.run(
        `check-budget-${budget.id}`,
        async () => {
          const now = new Date();
          const { start, end } = getUtcMonthBounds(now);

          const budgetAmount = Number(budget.amount);

          if (
            !Number.isFinite(budgetAmount) ||
            budgetAmount <= 0
          ) {
            return { status: "invalid-budget" };
          }

          if (!budget.user.email) {
            return { status: "missing-email" };
          }

          const transactions = await db.transaction.findMany({
            where: {
              userId: budget.userId,
              type: "EXPENSE",
              status: "COMPLETED",
              date: {
                gte: start,
                lt: end,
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

          const currency =
            budget.currency ||
            budget.user.baseCurrency ||
            "USD";

          const rateSet = await getExchangeRatesToBase(
            currency,
            transactions.map(
              (transaction) =>
                transaction.account?.currency || currency
            )
          );

          const totalExpenses = transactions.reduce(
            (total, transaction) => {
              const sourceCurrency =
                transaction.account?.currency || currency;

              return (
                total +
                convertAmount(
                  Number(transaction.amount),
                  sourceCurrency,
                  currency,
                  rateSet
                )
              );
            },
            0
          );

          const percentageUsed =
            (totalExpenses / budgetAmount) * 100;

          if (percentageUsed < 80) {
            return { status: "below-threshold" };
          }

          /*
           * Atomically claim the monthly alert.
           * Only one concurrent execution can claim it.
           */
          const alertAt = new Date();

          const claim = await db.budget.updateMany({
            where: {
              id: budget.id,
              OR: [
                { lastAlertSent: null },
                { lastAlertSent: { lt: start } },
              ],
            },
            data: {
              lastAlertSent: alertAt,
            },
          });

          if (claim.count !== 1) {
            return { status: "already-alerted" };
          }

          try {
            await sendEmail({
              to: budget.user.email,
              subject:
                "Budget Alert: You're nearing your monthly limit",
              react: React.createElement(EmailTemplate, {
                userName: budget.user.name || "there",
                type: "budget-alert",
                data: {
                  percentageUsed,
                  budgetAmount,
                  totalExpenses,
                  currency,
                  rateDate: rateSet.rateDate,
                },
              }),
            });

            return {
              status: "sent",
              percentageUsed,
            };
          } catch (error) {
            // Release the claim so Inngest can retry a failed delivery.
            await db.budget.updateMany({
              where: {
                id: budget.id,
                lastAlertSent: alertAt,
              },
              data: {
                lastAlertSent: null,
              },
            });

            throw error;
          }
        }
      );

      if (result?.status === "sent") {
        alertsSent += 1;
      } else {
        skipped += 1;
      }
    }

    return {
      checked: budgets.length,
      alertsProcessed: alertsSent,
      skipped,
    };
  }
);

/* =========================================================
   2. RECURRING TRANSACTION SCHEDULER
========================================================= */

export const triggerRecurringTransactions =
  inngest.createFunction(
    {
      id: "trigger-recurring-transactions",
      name: "Trigger Recurring Transactions",
      triggers: [{ cron: "0 0 * * *" }],
    },
    async ({ step }) => {
      const now = new Date();

      const recurringTransactions = await step.run(
        "fetch-recurring-transactions",
        async () => {
          const transactions = await db.transaction.findMany({
            where: {
              isRecurring: true,
              status: "COMPLETED",
              recurringInterval: {
                not: null,
              },
              OR: [
                {
                  nextRecurringDate: {
                    lte: now,
                  },
                },
                {
                  nextRecurringDate: null,
                },
              ],
            },
            select: {
              id: true,
              userId: true,
              date: true,
              nextRecurringDate: true,
              recurringInterval: true,
            },
            orderBy: {
              nextRecurringDate: "asc",
            },
            take: MAX_RECURRING_EVENTS_PER_RUN,
          });

          return transactions.map((transaction) => ({
            id: transaction.id,
            userId: transaction.userId,
            date: transaction.date.toISOString(),
            nextRecurringDate:
              transaction.nextRecurringDate?.toISOString() ||
              null,
            recurringInterval: transaction.recurringInterval,
          }));
        }
      );

      const events = [];

      for (const transaction of recurringTransactions) {
        /*
         * Existing records without nextRecurringDate are supported.
         * Their first occurrence is derived from the template date.
         */
        const scheduledFor = transaction.nextRecurringDate
          ? new Date(transaction.nextRecurringDate)
          : addRecurringInterval(
              new Date(transaction.date),
              transaction.recurringInterval
            );

        if (
          Number.isNaN(scheduledFor.getTime()) ||
          scheduledFor > now
        ) {
          continue;
        }

        const occurrenceId =
          scheduledFor.getTime();

        events.push({
          id: `recurring-transaction-${transaction.id}-${occurrenceId}`,
          name: "transaction.recurring.process",
          data: {
            transactionId: transaction.id,
            userId: transaction.userId,
            scheduledFor: scheduledFor.toISOString(),
            expectedNextRecurringDate:
              transaction.nextRecurringDate,
          },
        });
      }

      if (events.length === 0) {
        return {
          triggered: 0,
        };
      }

      /*
       * Use durable event sending and stable event IDs.
       * This prevents a replayed scheduler step from creating
       * a second set of occurrence events.
       */
      for (
        let start = 0;
        start < events.length;
        start += MAX_RECURRING_EVENTS_PER_RUN
      ) {
        const batch = events.slice(
          start,
          start + MAX_RECURRING_EVENTS_PER_RUN
        );

        const batchNumber = Math.floor(
          start / MAX_RECURRING_EVENTS_PER_RUN
        );

        await step.sendEvent(
          `enqueue-recurring-occurrences-${batchNumber}`,
          batch
        );
      }

      return {
        triggered: events.length,
      };
    }
  );

/* =========================================================
   3. RECURRING TRANSACTION PROCESSOR
========================================================= */

export const processRecurringTransaction =
  inngest.createFunction(
    {
      id: "process-recurring-transaction",
      name: "Process Recurring Transaction",

      triggers: [
        {
          event: "transaction.recurring.process",
        },
      ],

      // Prevent duplicate starts for the same occurrence.
      // The database compare-and-set below remains the durable guard.
      idempotency:
        "event.data.transactionId + '-' + event.data.scheduledFor",

      throttle: {
        limit: 10,
        period: "1m",
        key: "event.data.userId",
      },
    },
    async ({ event, step }) => {
      const parsedEvent = recurringEventSchema.safeParse(
        event?.data
      );

      if (!parsedEvent.success) {
        console.error(
          "Invalid recurring transaction event:",
          parsedEvent.error.flatten()
        );

        return {
          processed: false,
          reason: "invalid-event",
        };
      }

      const {
        transactionId,
        userId,
        scheduledFor: eventScheduledFor,
        expectedNextRecurringDate:
          eventExpectedNextDate,
      } = parsedEvent.data;

      const result = await step.run(
        "process-recurring-occurrence",
        async () => {
          return db.$transaction(async (tx) => {
            const template = await tx.transaction.findFirst({
              where: {
                id: transactionId,
                userId,
                isRecurring: true,
                status: "COMPLETED",
                recurringInterval: {
                  not: null,
                },
              },
            });

            if (!template) {
              return {
                processed: false,
                reason: "template-not-found",
              };
            }

            const actualNextDate =
              template.nextRecurringDate;

            /*
             * New events carry an expected date.
             * Old events without this property remain supported.
             */
            const expectedNextDate =
              eventExpectedNextDate !== undefined
                ? parseDate(eventExpectedNextDate)
                : actualNextDate;

            if (
              eventExpectedNextDate !== undefined &&
              eventExpectedNextDate !== null &&
              !expectedNextDate
            ) {
              return {
                processed: false,
                reason: "invalid-expected-date",
              };
            }

            if (
              expectedNextDate === null &&
              actualNextDate !== null
            ) {
              return {
                processed: false,
                reason: "stale-event",
              };
            }

            if (
              expectedNextDate !== null &&
              (
                !actualNextDate ||
                actualNextDate.getTime() !==
                  expectedNextDate.getTime()
              )
            ) {
              return {
                processed: false,
                reason: "stale-event",
              };
            }

            const scheduledDate = eventScheduledFor
              ? parseDate(eventScheduledFor)
              : actualNextDate ||
                addRecurringInterval(
                  template.date,
                  template.recurringInterval
                );

            if (!scheduledDate) {
              throw new Error(
                "Invalid recurring transaction scheduled date."
              );
            }

            /*
             * For legacy templates with no nextRecurringDate,
             * the expected occurrence must be calculated from
             * the original transaction date.
             */
            if (actualNextDate === null) {
              const firstOccurrence = addRecurringInterval(
                template.date,
                template.recurringInterval
              );

              if (
                scheduledDate.getTime() !==
                firstOccurrence.getTime()
              ) {
                return {
                  processed: false,
                  reason: "invalid-first-occurrence",
                };
              }
            } else if (
              scheduledDate.getTime() !==
              actualNextDate.getTime()
            ) {
              return {
                processed: false,
                reason: "scheduled-date-mismatch",
              };
            }

            if (scheduledDate > new Date()) {
              return {
                processed: false,
                reason: "not-due",
              };
            }

            const nextRecurringDate = addRecurringInterval(
              scheduledDate,
              template.recurringInterval
            );

            /*
             * Compare-and-set:
             * Only the first worker can advance this occurrence.
             * All other workers see count === 0.
             */
            const claim = await tx.transaction.updateMany({
              where: {
                id: template.id,
                userId,
                isRecurring: true,
                status: "COMPLETED",
                nextRecurringDate: actualNextDate,
                updatedAt: template.updatedAt,
              },
              data: {
                lastProcessed: scheduledDate,
                nextRecurringDate,
              },
            });

            if (claim.count !== 1) {
              return {
                processed: false,
                reason: "already-processed",
              };
            }

            const description = [
              template.description || "Recurring transaction",
              "(Recurring)",
            ].join(" ");

            const generated = await tx.transaction.create({
              data: {
                type: template.type,
                amount: template.amount,
                description,
                date: scheduledDate,
                category: template.category,
                status: "COMPLETED",

                userId: template.userId,
                accountId: template.accountId,

                isRecurring: false,
                recurringInterval: null,
                nextRecurringDate: null,
                lastProcessed: null,
              },
            });

            const balanceChange = addSignedBalanceAmount(
              template.type,
              template.amount
            );

            await tx.account.update({
              where: {
                id: template.accountId,
              },
              data: {
                balance: {
                  increment: balanceChange,
                },
              },
            });

            return {
              processed: true,
              transactionId: generated.id,
              nextRecurringDate:
                nextRecurringDate.toISOString(),
            };
          });
        }
      );

      return result;
    }
  );

/* =========================================================
   4. MONTHLY REPORT
========================================================= */

export const generateMonthlyReport = inngest.createFunction(
  {
    id: "generate-monthly-report",
    name: "Generate Monthly Report",
    triggers: [{ cron: "0 1 1 * *" }],
  },
  async ({ step }) => {
    const users = await step.run(
      "fetch-monthly-report-users",
      async () => {
        const records = await db.user.findMany({
          select: {
            id: true,
            email: true,
            name: true,
            baseCurrency: true,
          },
        });

        return records.map((user) => ({
          id: user.id,
          email: user.email,
          name: user.name,
          baseCurrency: user.baseCurrency || "USD",
        }));
      }
    );

    const now = new Date();

    const lastMonth = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth() - 1,
        1
      )
    );

    const monthName = lastMonth.toLocaleString("en-US", {
      month: "long",
      timeZone: "UTC",
    });

    let reportsSent = 0;
    let reportsFailed = 0;

    for (const user of users) {
      try {
        await step.run(
          `send-monthly-report-${user.id}`,
          async () => {
            if (!user.email) {
              return {
                sent: false,
                reason: "missing-email",
              };
            }

            const stats = await getMonthlyStats(
              user.id,
              lastMonth,
              user.baseCurrency
            );

            const insights = await generateFinancialInsights(
              stats,
              monthName
            );

            await sendEmail({
              to: user.email,
              subject:
                `Your Monthly Financial Report - ${monthName}`,

              react: React.createElement(EmailTemplate, {
                userName: user.name || "there",
                type: "monthly-report",
                data: {
                  stats,
                  month: monthName,
                  insights,
                  currency: stats.currency,
                  rateDate: stats.rateDate,
                },
              }),
            });

            return {
              sent: true,
              email: user.email,
            };
          }
        );

        reportsSent += 1;
      } catch (error) {
        reportsFailed += 1;

        console.error(
          `Monthly report failed for user ${user.id}:`,
          error
        );
      }
    }

    return {
      processed: users.length,
      reportsSent,
      reportsFailed,
      month: monthName,
    };
  }
);

/* =========================================================
   AI INSIGHTS
========================================================= */

async function generateFinancialInsights(stats, month) {
  const fallback = getFallbackInsights(stats);

  if (!process.env.GEMINI_API_KEY) {
    return fallback;
  }

  const genAI = new GoogleGenerativeAI(
    process.env.GEMINI_API_KEY
  );

  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
  });

  const prompt = `
You are analyzing an actual user's personal finance report.

Reporting month: ${month}
Reporting currency: ${stats.currency}
Reference exchange-rate date: ${stats.rateDate || "Not applicable"}

Completed income:
${stats.totalIncome}

Completed expenses:
${stats.totalExpenses}

Completed transaction count:
${stats.transactionCount}

Expenses by category:
${JSON.stringify(stats.byCategory)}

Generate exactly three concise, useful observations.

Rules:
- Use only the financial data provided.
- Do not invent transactions, percentages, amounts, merchants or categories.
- Do not claim that a user saved money unless income and expenses support it.
- Avoid generic investment recommendations.
- If the data is insufficient, explain that clearly.
- Return only a JSON array containing three strings.
`;

  try {
    const result = await model.generateContent(prompt);

    const responseText = result.response
      .text()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const match = responseText.match(/\[[\s\S]*\]/);

    if (!match) {
      return fallback;
    }

    const parsed = z
      .array(
        z.string().trim().min(1).max(300)
      )
      .min(1)
      .max(5)
      .safeParse(JSON.parse(match[0]));

    if (!parsed.success) {
      return fallback;
    }

    return parsed.data.slice(0, 3);
  } catch (error) {
    console.error("AI insights generation failed:", error);

    return fallback;
  }
}

/* =========================================================
   MONTHLY STATS
========================================================= */

async function getMonthlyStats(
  userId,
  month,
  baseCurrency
) {
  const startDate = new Date(
    Date.UTC(
      month.getUTCFullYear(),
      month.getUTCMonth(),
      1
    )
  );

  const endDate = new Date(
    Date.UTC(
      month.getUTCFullYear(),
      month.getUTCMonth() + 1,
      1
    )
  );

  const transactions = await db.transaction.findMany({
    where: {
      userId,
      status: "COMPLETED",
      date: {
        gte: startDate,
        lt: endDate,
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

  const currencies = transactions.map(
    (transaction) =>
      transaction.account?.currency || baseCurrency
  );

  const rateSet = await getExchangeRatesToBase(
    baseCurrency,
    currencies
  );

  const stats = {
    totalIncome: 0,
    totalExpenses: 0,
    byCategory: {},
    transactionCount: transactions.length,
    currency: baseCurrency,
    rateDate: rateSet.rateDate,
  };

  for (const transaction of transactions) {
    const sourceCurrency =
      transaction.account?.currency || baseCurrency;

    const amount = convertAmount(
      Number(transaction.amount),
      sourceCurrency,
      baseCurrency,
      rateSet
    );

    if (transaction.type === "EXPENSE") {
      stats.totalExpenses += amount;

      stats.byCategory[transaction.category] =
        (stats.byCategory[transaction.category] || 0) +
        amount;
    } else if (transaction.type === "INCOME") {
      stats.totalIncome += amount;
    }
  }

  // Keep the report values at currency precision.
  stats.totalIncome = Number(
    stats.totalIncome.toFixed(2)
  );

  stats.totalExpenses = Number(
    stats.totalExpenses.toFixed(2)
  );

  for (const category of Object.keys(stats.byCategory)) {
    stats.byCategory[category] = Number(
      stats.byCategory[category].toFixed(2)
    );
  }

  return stats;
}

/* =========================================================
   5. BILL REMINDERS
========================================================= */

export const billReminder = inngest.createFunction(
  {
    id: "bill-reminder",
    name: "Bill Reminder",
    triggers: [{ cron: "0 9 * * *" }],
  },
  async ({ step }) => {
    const now = new Date();

    const todayStart = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate()
      )
    );

    const reminderEnd = new Date(todayStart);

    reminderEnd.setUTCDate(
      reminderEnd.getUTCDate() + 3
    );

    const upcomingBills = await step.run(
      "fetch-upcoming-bill-records",
      async () => {
        const bills = await db.bill.findMany({
          where: {
            isActive: true,
            status: "PENDING",
            dueDate: {
              lte: reminderEnd,
            },
            OR: [
              {
                lastReminderSentAt: null,
              },
              {
                lastReminderSentAt: {
                  lt: db.bill.fields.dueDate,
                },
              },
            ],
          },
          include: {
            user: {
              select: {
                id: true,
                email: true,
                name: true,
              },
            },
          },
          orderBy: {
            dueDate: "asc",
          },
          take: 500,
        });

        return bills.map((bill) => ({
          id: bill.id,
          name: bill.name,
          amount: Number(bill.amount),
          currency: bill.currency || "USD",
          dueDate: bill.dueDate.toISOString(),
          updatedAt: bill.updatedAt.toISOString(),
          user: {
            id: bill.user.id,
            email: bill.user.email,
            name: bill.user.name,
          },
        }));
      }
    );

    let remindersSent = 0;
    let skipped = 0;

    for (const bill of upcomingBills) {
      const dueDate = new Date(bill.dueDate);

      const result = await step.run(
        `send-bill-reminder-${bill.id}-${dueDate.getTime()}`,
        async () => {
          if (!bill.user.email) {
            return {
              sent: false,
              reason: "missing-email",
            };
          }

          /*
           * Claim this bill's current due occurrence.
           * The due-date and updatedAt comparisons prevent a stale
           * bill snapshot from claiming an edited bill.
           */
          const reminderAt = new Date();

          const claim = await db.bill.updateMany({
            where: {
              id: bill.id,
              status: "PENDING",
              isActive: true,
              dueDate,
              updatedAt: new Date(bill.updatedAt),
              OR: [
                {
                  lastReminderSentAt: null,
                },
                {
                  lastReminderSentAt: {
                    lt: dueDate,
                  },
                },
              ],
            },
            data: {
              lastReminderSentAt: reminderAt,
            },
          });

          if (claim.count !== 1) {
            return {
              sent: false,
              reason: "already-claimed",
            };
          }

          try {
            await sendEmail({
              to: bill.user.email,
              subject: `Upcoming Bill Reminder: ${bill.name}`,
              react: React.createElement(EmailTemplate, {
                userName: bill.user.name || "there",
                type: "bill-reminder",
                data: {
                  name: bill.name,
                  amount: bill.amount,
                  currency: bill.currency,
                  dueDate: bill.dueDate,
                },
              }),
            });

            return {
              sent: true,
              billId: bill.id,
            };
          } catch (error) {
            await db.bill.updateMany({
              where: {
                id: bill.id,
                status: "PENDING",
                dueDate,
                lastReminderSentAt: reminderAt,
              },
              data: {
                lastReminderSentAt: null,
              },
            });

            throw error;
          }
        }
      );

      if (result?.sent) {
        remindersSent += 1;
      } else {
        skipped += 1;
      }
    }

    return {
      checked: upcomingBills.length,
      remindersSent,
      skipped,
    };
  }
);
