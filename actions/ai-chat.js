
"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { parseFinanceIntent } from "@/lib/ai/intent-parser";
import {
  convertAmount,
  getExchangeRatesToBase,
} from "@/lib/currency";
import { formatCurrency } from "@/lib/currency-format";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const PERIOD_LABELS = {
  CURRENT_MONTH: "this month",
  PREVIOUS_MONTH: "last month",
  ALL_TIME: "all time",
};

async function getAuthenticatedUser() {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const user = await db.user.findUnique({
    where: { clerkUserId: userId },
    select: {
      id: true,
      baseCurrency: true,
    },
  });

  if (!user) {
    throw new Error("User not found");
  }

  return user;
}

function accessibleAccountWhere(userId) {
  return {
    OR: [
      { userId },
      {
        members: {
          some: {
            userId,
            role: {
              in: ["OWNER", "MEMBER"],
            },
          },
        },
      },
    ],
  };
}

function getDateRange(period) {
  const now = new Date();

  if (period === "ALL_TIME") {
    return null;
  }

  const currentMonthStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    1
  );

  const nextMonthStart = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    1
  );

  if (period === "PREVIOUS_MONTH") {
    return {
      gte: new Date(
        now.getFullYear(),
        now.getMonth() - 1,
        1
      ),
      lt: currentMonthStart,
    };
  }

  return {
    gte: currentMonthStart,
    lt: nextMonthStart,
  };
}

function periodLabel(period) {
  return PERIOD_LABELS[period] || "this month";
}

async function getCompletedTransactions(
  userId,
  type,
  period = "CURRENT_MONTH",
  category
) {
  const dateRange = getDateRange(period);

  return db.transaction.findMany({
    where: {
      type,
      status: "COMPLETED",

      account: {
        is: accessibleAccountWhere(userId),
      },

      ...(dateRange
        ? { date: dateRange }
        : {}),

      ...(category
        ? {
            category: {
              equals: category,
              mode: "insensitive",
            },
          }
        : {}),
    },

    include: {
      account: {
        select: {
          name: true,
          currency: true,
        },
      },
    },

    orderBy: {
      date: "desc",
    },
  });
}

async function convertTransactionAmounts(
  transactions,
  baseCurrency
) {
  const currencies = transactions.map(
    (transaction) =>
      transaction.account?.currency || baseCurrency
  );

  const rateSet = await getExchangeRatesToBase(
    baseCurrency,
    currencies
  );

  return {
    rateSet,

    items: transactions.map((transaction) => {
      const sourceCurrency =
        transaction.account?.currency || baseCurrency;

      const amount = convertAmount(
        Number(transaction.amount),
        sourceCurrency,
        baseCurrency,
        rateSet
      );

      return {
        transaction,
        amount,
      };
    }),
  };
}

async function calculateTransactionTotal(
  transactions,
  baseCurrency
) {
  const converted =
    await convertTransactionAmounts(
      transactions,
      baseCurrency
    );

  const total = converted.items.reduce(
    (sum, item) => sum + item.amount,
    0
  );

  return {
    total: Number(total.toFixed(2)),
    rateDate: converted.rateSet.rateDate,
  };
}

async function answerFinancialQuestion(
  user,
  question,
  history = []
) {
  const baseCurrency = user.baseCurrency || "USD";

  const safeQuestion = z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .parse(question);

  const intentHistory = history
    .filter(
      (message) =>
        message.role === "USER" &&
        typeof message.content === "string"
    )
    .slice(-4);

  const intent = await parseFinanceIntent(
    safeQuestion,
    intentHistory
  );

  switch (intent.intent) {
    case "total_spending":
    case "total_income":
    case "category_spending": {
      const type =
        intent.intent === "total_income"
          ? "INCOME"
          : "EXPENSE";

      const transactions = await getCompletedTransactions(
        user.id,
        type,
        intent.period,
        intent.intent === "category_spending"
          ? intent.category
          : undefined
      );

      const result = await calculateTransactionTotal(
        transactions,
        baseCurrency
      );

      const formatted = formatCurrency(
        result.total,
        baseCurrency
      );

      const period = periodLabel(intent.period);

      if (intent.intent === "category_spending") {
        return `Your recorded completed expenses in ${intent.category} for ${period} total ${formatted}.`;
      }

      if (intent.intent === "total_income") {
        return `Your recorded completed income for ${period} totals ${formatted}.`;
      }

      return `Your recorded completed expenses for ${period} total ${formatted}.`;
    }

    case "top_spending_category": {
      const transactions = await getCompletedTransactions(
        user.id,
        "EXPENSE",
        intent.period
      );

      const converted =
        await convertTransactionAmounts(
          transactions,
          baseCurrency
        );

      const categories = new Map();

      for (const item of converted.items) {
        const rawCategory =
          item.transaction.category || "Other";

        const key = rawCategory.trim().toLowerCase();

        const existing = categories.get(key);

        if (existing) {
          existing.amount += item.amount;
        } else {
          categories.set(key, {
            category: rawCategory,
            amount: item.amount,
          });
        }
      }

      const ranked = [...categories.values()].sort(
        (a, b) => b.amount - a.amount
      );

      if (ranked.length === 0) {
        return `You have no completed expenses recorded for ${periodLabel(intent.period)}.`;
      }

      const top = ranked[0];

      return `Your highest-spending category for ${periodLabel(intent.period)} is ${top.category}, with ${formatCurrency(top.amount, baseCurrency)} in recorded expenses.`;
    }

    case "budget_status": {
      const budget = await db.budget.findUnique({
        where: {
          userId: user.id,
        },
      });

      if (!budget) {
        return "You haven't set a monthly budget yet. Set one from the Monthly Budget section on your dashboard.";
      }

      const transactions = await getCompletedTransactions(
        user.id,
        "EXPENSE",
        "CURRENT_MONTH"
      );

      const currencies = [
        budget.currency || baseCurrency,
        ...transactions.map(
          (transaction) =>
            transaction.account?.currency || baseCurrency
        ),
      ];

      const rateSet = await getExchangeRatesToBase(
        baseCurrency,
        currencies
      );

      const spent = transactions.reduce(
        (sum, transaction) => {
          return (
            sum +
            convertAmount(
              Number(transaction.amount),
              transaction.account?.currency || baseCurrency,
              baseCurrency,
              rateSet
            )
          );
        },
        0
      );

      const limit = convertAmount(
        Number(budget.amount),
        budget.currency || baseCurrency,
        baseCurrency,
        rateSet
      );

      const remaining = limit - spent;

      if (remaining < 0) {
        return `Your monthly budget is ${formatCurrency(limit, baseCurrency)}. You've spent ${formatCurrency(spent, baseCurrency)}, which is ${formatCurrency(Math.abs(remaining), baseCurrency)} over budget.`;
      }

      return `Your monthly budget is ${formatCurrency(limit, baseCurrency)}. You've spent ${formatCurrency(spent, baseCurrency)} and have ${formatCurrency(remaining, baseCurrency)} remaining.`;
    }

    case "account_balances": {
      const accounts = await db.account.findMany({
        where: accessibleAccountWhere(user.id),
        select: {
          id: true,
          name: true,
          balance: true,
          currency: true,
        },
        orderBy: {
          isDefault: "desc",
        },
      });

      if (accounts.length === 0) {
        return "You don't have any accessible accounts yet.";
      }

      const rateSet = await getExchangeRatesToBase(
        baseCurrency,
        accounts.map(
          (account) => account.currency || baseCurrency
        )
      );

      const converted = accounts.map((account) => {
        const sourceCurrency =
          account.currency || baseCurrency;

        return {
          name: account.name,
          originalBalance: Number(account.balance),
          originalCurrency: sourceCurrency,
          balance: convertAmount(
            Number(account.balance),
            sourceCurrency,
            baseCurrency,
            rateSet
          ),
        };
      });

      const total = converted.reduce(
        (sum, account) => sum + account.balance,
        0
      );

      const lines = converted.map(
        (account) =>
          `${account.name}: ${formatCurrency(account.originalBalance, account.originalCurrency)}`
      );

      return `Your accessible account balances:\n${lines.join("\n")}\n\nCombined balance in ${baseCurrency}: ${formatCurrency(total, baseCurrency)}.`;
    }

    case "subscription_count": {
      const count = await db.transaction.count({
        where: {
          type: "EXPENSE",
          status: "COMPLETED",
          isRecurring: true,
          account: {
            is: accessibleAccountWhere(user.id),
          },
        },
      });

      return `You have ${count} recorded recurring expense entries. This includes subscriptions and other recurring payments.`;
    }

    case "debt_total": {
      const debts = await db.debt.findMany({
        where: {
          userId: user.id,
        },
      });

      if (debts.length === 0) {
        return "You haven't added any debts to your Debt Repayment Planner.";
      }

      const rateSet = await getExchangeRatesToBase(
        baseCurrency,
        debts.map(
          (debt) => debt.currency || baseCurrency
        )
      );

      const total = debts.reduce(
        (sum, debt) =>
          sum +
          convertAmount(
            Number(debt.balance),
            debt.currency || baseCurrency,
            baseCurrency,
            rateSet
          ),
        0
      );

      return `Your recorded outstanding debt totals ${formatCurrency(total, baseCurrency)} across ${debts.length} debt records.`;
    }

    case "recent_transactions": {
      const transactions = await db.transaction.findMany({
        where: {
          status: "COMPLETED",
          account: {
            is: accessibleAccountWhere(user.id),
          },
        },

        include: {
          account: {
            select: {
              currency: true,
              name: true,
            },
          },
        },

        orderBy: {
          date: "desc",
        },

        take: 5,
      });

      if (transactions.length === 0) {
        return "You don't have any completed transactions recorded yet.";
      }

      const converted =
        await convertTransactionAmounts(
          transactions,
          baseCurrency
        );

      const lines = converted.items.map(
        ({ transaction, amount }) => {
          const type =
            transaction.type === "INCOME"
              ? "Income"
              : "Expense";

          const date = new Date(
            transaction.date
          )
            .toISOString()
            .slice(0, 10);

          return `${date} · ${type} · ${transaction.description || transaction.category} · ${formatCurrency(amount, baseCurrency)}`;
        }
      );

      return `Here are your five most recent completed transactions:\n${lines.join("\n")}`;
    }

    default:
      return "I can help with your recorded income, expenses, category spending, budget status, account balances, recurring payments, debt totals and recent transactions. Try asking about one of these.";
  }
}

export async function askFinanceAI(question) {
  try {
    const user = await getAuthenticatedUser();

    return await answerFinancialQuestion(
      user,
      question
    );
  } catch (error) {
    console.error(
      "Spendora AI request failed:",
      error
    );

    return "I couldn't safely calculate that because the required financial data or exchange rates could not be verified. Please try again later.";
  }
}

export async function getAIConversations() {
  const user = await getAuthenticatedUser();

  const conversations =
    await db.assistantConversation.findMany({
      where: {
        userId: user.id,
      },

      orderBy: {
        updatedAt: "desc",
      },

      take: 50,

      include: {
        messages: {
          orderBy: {
            createdAt: "desc",
          },
          take: 1,
          select: {
            content: true,
            role: true,
          },
        },
      },
    });

  return conversations.map((conversation) => ({
    id: conversation.id,
    title: conversation.title,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    lastMessage:
      conversation.messages[0]?.content || "",
  }));
}

export async function getAIConversationMessages(
  conversationId
) {
  const user = await getAuthenticatedUser();

  const safeId = z.string().uuid().parse(
    conversationId
  );

  const conversation =
    await db.assistantConversation.findFirst({
      where: {
        id: safeId,
        userId: user.id,
      },

      select: {
        id: true,
        title: true,
      },
    });

  if (!conversation) {
    throw new Error("Conversation not found.");
  }

  const latestMessages =
    await db.assistantMessage.findMany({
      where: {
        conversationId: conversation.id,
      },

      orderBy: {
        createdAt: "desc",
      },

      take: 200,
    });

  return {
    success: true,
    conversation,
    messages: latestMessages.reverse(),
    truncated: latestMessages.length === 200,
  };
}

export async function sendAIMessage(data) {
  const user = await getAuthenticatedUser();

  const input = z.object({
    conversationId: z.string().uuid().nullable().optional(),
    content: z.string().trim().min(1).max(1000),
  }).parse(data ?? {});

  try {
    let conversation;
    let history = [];

    if (input.conversationId) {
      conversation =
        await db.assistantConversation.findFirst({
          where: {
            id: input.conversationId,
            userId: user.id,
          },
        });

      if (!conversation) {
        throw new Error("Conversation not found.");
      }

      const previousMessages =
        await db.assistantMessage.findMany({
          where: {
            conversationId: conversation.id,
          },

          orderBy: {
            createdAt: "desc",
          },

          take: 8,

          select: {
            role: true,
            content: true,
          },
        });

      history = previousMessages.reverse();
    } else {
      conversation =
        await db.assistantConversation.create({
          data: {
            userId: user.id,
            title: "New conversation",
          },
        });
    }

    const userMessage =
      await db.assistantMessage.create({
        data: {
          conversationId: conversation.id,
          role: "USER",
          content: input.content,
        },
      });

    const title =
      input.content.replace(/\s+/g, " ").trim();

    await db.assistantConversation.update({
      where: {
        id: conversation.id,
      },
      data: {
        title:
          conversation.title === "New conversation"
            ? title.length > 55
              ? `${title.slice(0, 52)}...`
              : title
            : conversation.title,
        updatedAt: new Date(),
      },
    });

    let answer;

    try {
      answer = await answerFinancialQuestion(
        user,
        input.content,
        history
      );
    } catch (error) {
      console.error(
        "Spendora AI financial lookup failed:",
        error
      );

      answer =
        "I couldn't safely calculate that because the required financial data or exchange rates could not be verified. Please try again later.";
    }

    const assistantMessage =
      await db.assistantMessage.create({
        data: {
          conversationId: conversation.id,
          role: "ASSISTANT",
          content: answer,
        },
      });

    await db.assistantConversation.update({
      where: {
        id: conversation.id,
      },
      data: {
        updatedAt: new Date(),
      },
    });

    revalidatePath("/dashboard");

    return {
      success: true,
      conversationId: conversation.id,
      userMessage,
      assistantMessage,
    };
  } catch (error) {
    console.error(
      "Persistent AI message failed:",
      error
    );

    return {
      success: false,
      message:
        error.message || "Could not send your message.",
    };
  }
}

export async function deleteAIConversation(
  conversationId
) {
  const user = await getAuthenticatedUser();

  const safeId = z.string().uuid().parse(
    conversationId
  );

  const result =
    await db.assistantConversation.deleteMany({
      where: {
        id: safeId,
        userId: user.id,
      },
    });

  if (result.count === 0) {
    throw new Error("Conversation not found.");
  }

  return { success: true };
}
