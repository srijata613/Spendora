
"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { addRecurringInterval } from "@/lib/recurrence";

function makeEvent({
  id,
  type,
  title,
  description,
  date,
  amount,
  currency,
  status = "UPCOMING",
  href,
}) {
  return {
    id,
    type,
    title,
    description: description || "",
    date: new Date(date).toISOString(),
    amount:
      amount === null || amount === undefined
        ? null
        : Number(amount),
    currency: currency || null,
    status,
    href: href || null,
  };
}

function addGoalInterval(dateValue, frequency) {
  const date = new Date(dateValue);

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

function inRange(date, start, end) {
  const time = date.getTime();

  return (
    Number.isFinite(time) &&
    time >= start.getTime() &&
    time < end.getTime()
  );
}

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

export async function getFinancialCalendarEvents(
  startValue,
  endValue
) {
  const user = await getAuthenticatedUser();

  const input = z.object({
    start: z.coerce.date(),
    end: z.coerce.date(),
  }).parse({
    start: startValue,
    end: endValue,
  });

  const start = input.start;
  const end = input.end;

  if (
    end <= start ||
    end.getTime() - start.getTime() >
      93 * 24 * 60 * 60 * 1000
  ) {
    throw new Error(
      "Calendar range must be valid and no longer than 93 days."
    );
  }

  const events = [];

  const [
    bills,
    billPayments,
    transactions,
    recurringTransactions,
    debts,
    debtPayments,
    goals,
    manualLiabilities,
  ] = await Promise.all([
    db.bill.findMany({
      where: {
        userId: user.id,
        isActive: true,
        status: "PENDING",
        dueDate: { lt: end },
      },
      select: {
        id: true,
        name: true,
        amount: true,
        currency: true,
        dueDate: true,
        recurringInterval: true,
      },
      take: 500,
    }),

    db.billPayment.findMany({
      where: {
        userId: user.id,
        paidAt: {
          gte: start,
          lt: end,
        },
      },
      include: {
        bill: {
          select: { name: true },
        },
      },
      orderBy: { paidAt: "asc" },
      take: 500,
    }),

    db.transaction.findMany({
      where: {
        userId: user.id,
        status: "COMPLETED",
        isRecurring: false,
        date: {
          gte: start,
          lt: end,
        },
      },
      include: {
        account: {
          select: {
            name: true,
            currency: true,
          },
        },
      },
      orderBy: { date: "asc" },
      take: 1000,
    }),

    db.transaction.findMany({
      where: {
        userId: user.id,
        isRecurring: true,
        status: "COMPLETED",
        recurringInterval: { not: null },
      },
      select: {
        id: true,
        type: true,
        amount: true,
        description: true,
        category: true,
        date: true,
        nextRecurringDate: true,
        recurringInterval: true,
        account: {
          select: {
            name: true,
            currency: true,
          },
        },
      },
      take: 500,
    }),

    db.debt.findMany({
      where: {
        userId: user.id,
        balance: { gt: 0 },
      },
      select: {
        id: true,
        name: true,
        balance: true,
        minimumPayment: true,
        currency: true,
        paymentDueDay: true,
      },
      take: 500,
    }),

    db.debtPayment.findMany({
      where: {
        userId: user.id,
        paidAt: {
          gte: start,
          lt: end,
        },
      },
      include: {
        debt: {
          select: { name: true, currency: true },
        },
      },
      orderBy: { paidAt: "asc" },
      take: 500,
    }),

    db.savingsGoal.findMany({
      where: {
        userId: user.id,
        status: {
          in: ["ACTIVE", "PAUSED"],
        },
      },
      include: {
        contributions: {
          where: {
            contributionDate: {
              gte: start,
              lt: end,
            },
          },
          orderBy: {
            contributionDate: "asc",
          },
        },
      },
      take: 500,
    }),

    db.manualLiability.findMany({
        where: {
            userId: user.id,
            isActive: true,
            dueDate: {
                gte: start,
                lt: end,
            },
        },
        select: {
            id: true,
            name: true,
            balance: true,
            currency: true,
            dueDate: true,
        },
        take: 500,
        }),
  ]);

  // ------------------------------------------------------
  // Bills and recurring bill due dates
  // ------------------------------------------------------

  for (const bill of bills) {
    let dueDate = new Date(bill.dueDate);

    if (bill.recurringInterval) {
      let guard = 0;

      while (
        dueDate < start &&
        guard < 600
      ) {
        dueDate = addRecurringInterval(
          dueDate,
          bill.recurringInterval
        );

        guard += 1;
      }

      while (
        dueDate < end &&
        guard < 620
      ) {
        if (inRange(dueDate, start, end)) {
          events.push(
            makeEvent({
              id: `bill-${bill.id}-${dueDate.toISOString()}`,
              type: "BILL",
              title: bill.name,
              description: "Upcoming bill payment",
              date: dueDate,
              amount: bill.amount,
              currency: bill.currency,
              href: "/dashboard",
            })
          );
        }

        dueDate = addRecurringInterval(
          dueDate,
          bill.recurringInterval
        );

        guard += 1;
      }
    } else if (inRange(dueDate, start, end)) {
      events.push(
        makeEvent({
          id: `bill-${bill.id}`,
          type: "BILL",
          title: bill.name,
          description: "One-time bill due",
          date: dueDate,
          amount: bill.amount,
          currency: bill.currency,
          href: "/dashboard",
        })
      );
    }
  }

  for (const payment of billPayments) {
    events.push(
      makeEvent({
        id: `bill-payment-${payment.id}`,
        type: "BILL_PAID",
        title: `${payment.bill.name} paid`,
        description: payment.note || "Bill payment recorded",
        date: payment.paidAt,
        amount: payment.amount,
        currency: payment.currency,
        status: "COMPLETED",
        href: "/dashboard",
      })
    );
  }

    for (const liability of manualLiabilities) {
      events.push(
        makeEvent({
            id: `manual-liability-due-${liability.id}`,
            type: "LIABILITY_DUE",
            title: `${liability.name} due`,
            description: "Manual liability due date",
            date: liability.dueDate,
            amount: liability.balance,
            currency: liability.currency,
            href: "/net-worth",
        })
      );
    }

  // ------------------------------------------------------
  // Completed transaction activity
  // ------------------------------------------------------

  for (const transaction of transactions) {
    events.push(
      makeEvent({
        id: `transaction-${transaction.id}`,
        type: transaction.type,
        title:
          transaction.description ||
          transaction.category ||
          "Transaction",
        description: `${transaction.category} · ${transaction.account.name}`,
        date: transaction.date,
        amount: transaction.amount,
        currency: transaction.account.currency,
        status: "COMPLETED",
        href: "/transactions",
      })
    );
  }

  // ------------------------------------------------------
  // Future recurring transaction occurrences
  // ------------------------------------------------------

  for (const transaction of recurringTransactions) {
    let scheduledDate = transaction.nextRecurringDate
      ? new Date(transaction.nextRecurringDate)
      : addRecurringInterval(
          transaction.date,
          transaction.recurringInterval
        );

    let guard = 0;

    while (
      scheduledDate < start &&
      guard < 600
    ) {
      scheduledDate = addRecurringInterval(
        scheduledDate,
        transaction.recurringInterval
      );

      guard += 1;
    }

    while (
      scheduledDate < end &&
      guard < 620
    ) {
      if (inRange(scheduledDate, start, end)) {
        const kind =
          transaction.type === "INCOME"
            ? "Recurring income"
            : "Recurring expense";

        events.push(
          makeEvent({
            id: `recurring-${transaction.id}-${scheduledDate.toISOString()}`,
            type: "RECURRING",
            title:
              transaction.description || kind,
            description: `${kind} · ${transaction.account.name}`,
            date: scheduledDate,
            amount: transaction.amount,
            currency: transaction.account.currency,
            status: "UPCOMING",
            href: "/transactions",
          })
        );
      }

      scheduledDate = addRecurringInterval(
        scheduledDate,
        transaction.recurringInterval
      );

      guard += 1;
    }
  }

  // ------------------------------------------------------
  // Debt repayment schedules and actual payments
  // ------------------------------------------------------

  for (const debt of debts) {
    if (!debt.paymentDueDay) continue;

    const monthCursor = new Date(
      Date.UTC(
        start.getUTCFullYear(),
        start.getUTCMonth(),
        1
      )
    );

    while (monthCursor < end) {
      const dueDate = new Date(
        Date.UTC(
          monthCursor.getUTCFullYear(),
          monthCursor.getUTCMonth(),
          debt.paymentDueDay,
          12
        )
      );

      if (inRange(dueDate, start, end)) {
        events.push(
          makeEvent({
            id: `debt-due-${debt.id}-${dueDate.toISOString().slice(0, 7)}`,
            type: "DEBT_DUE",
            title: `${debt.name} repayment`,
            description: "Configured minimum payment due date",
            date: dueDate,
            amount: debt.minimumPayment,
            currency: debt.currency,
            href: "/dashboard#debt-planner",
          })
        );
      }

      monthCursor.setUTCMonth(
        monthCursor.getUTCMonth() + 1
      );
    }
  }

  for (const payment of debtPayments) {
    events.push(
      makeEvent({
        id: `debt-payment-${payment.id}`,
        type: "DEBT_PAYMENT",
        title: `${payment.debt.name} payment`,
        description: payment.note || "Repayment recorded",
        date: payment.paidAt,
        amount: payment.amount,
        currency: payment.debt.currency,
        status: "COMPLETED",
        href: "/dashboard#debt-planner",
      })
    );
  }

  // ------------------------------------------------------
  // Savings goals, contributions and planned reminders
  // ------------------------------------------------------

  for (const goal of goals) {
    if (
      goal.targetDate &&
      inRange(new Date(goal.targetDate), start, end)
    ) {
      events.push(
        makeEvent({
          id: `goal-target-${goal.id}`,
          type: "SAVINGS_GOAL",
          title: `${goal.name} target date`,
          description: "Savings goal target date",
          date: goal.targetDate,
          href: "/goals",
        })
      );
    }

    for (const contribution of goal.contributions) {
      events.push(
        makeEvent({
          id: `goal-contribution-${contribution.id}`,
          type: "SAVINGS_CONTRIBUTION",
          title: `${goal.name} contribution`,
          description: contribution.note || "Savings allocation recorded",
          date: contribution.contributionDate,
          amount: contribution.amount,
          currency: contribution.currency,
          status: "COMPLETED",
          href: "/goals",
        })
      );
    }

    if (
      goal.status === "ACTIVE" &&
      goal.contributionFrequency &&
      goal.recurringContributionAmount &&
      goal.nextContributionDate
    ) {
      let plannedDate = new Date(
        goal.nextContributionDate
      );

      let guard = 0;

      while (
        plannedDate < start &&
        guard < 120
      ) {
        plannedDate = addGoalInterval(
          plannedDate,
          goal.contributionFrequency
        );

        if (!plannedDate) break;

        guard += 1;
      }

      while (
        plannedDate &&
        plannedDate < end &&
        guard < 130
      ) {
        if (inRange(plannedDate, start, end)) {
          events.push(
            makeEvent({
              id: `goal-plan-${goal.id}-${plannedDate.toISOString()}`,
              type: "SAVINGS_PLAN",
              title: `${goal.name} planned contribution`,
              description: "Planned savings contribution reminder",
              date: plannedDate,
              amount: goal.recurringContributionAmount,
              currency: goal.currency,
              href: "/goals",
            })
          );
        }

        plannedDate = addGoalInterval(
          plannedDate,
          goal.contributionFrequency
        );

        guard += 1;
      }
    }
  }

  events.sort(
    (a, b) =>
      new Date(a.date).getTime() -
      new Date(b.date).getTime()
  );

  return events;
}
