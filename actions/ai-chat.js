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

  const intent = await parseFinanceIntent(
    safeQuestion,
    history
  );

  switch (intent.intent) {
    case "category_spending":
    case "total_spending":
    case "total_income": {
      const transactions = await db.transaction.findMany({
        where: {
          userId: user.id,
          type:
            intent.intent === "total_income"
              ? "INCOME"
              : "EXPENSE",
          status: "COMPLETED",

          ...(intent.intent === "category_spending"
            ? {
                category: {
                  equals: intent.category,
                  mode: "insensitive",
                },
              }
            : {}),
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

      const total = transactions.reduce(
        (sum, transaction) => {
          const sourceCurrency =
            transaction.account?.currency || baseCurrency;

          return (
            sum +
            convertAmount(
              Number(transaction.amount),
              sourceCurrency,
              baseCurrency,
              rateSet
            )
          );
        },
        0
      );

      const formatted = formatCurrency(
        total,
        baseCurrency
      );

      if (intent.intent === "category_spending") {
        return `Your recorded completed expenses in ${intent.category} total ${formatted}.`;
      }

      if (intent.intent === "total_income") {
        return `Your recorded completed income totals ${formatted}.`;
      }

      return `Your recorded completed expenses total ${formatted}.`;
    }

    case "subscription_count": {
      const count = await db.transaction.count({
        where: {
          userId: user.id,
          type: "EXPENSE",
          status: "COMPLETED",
          isRecurring: true,
        },
      });

      return `You have ${count} recorded recurring expenses. This includes subscriptions and other recurring payments.`;
    }

    case "debt_total": {
      const debts = await db.debt.findMany({
        where: { userId: user.id },
      });

      const rateSet = await getExchangeRatesToBase(
        baseCurrency,
        debts.map(
          (debt) => debt.currency || baseCurrency
        )
      );

      const total = debts.reduce(
        (sum, debt) => {
          return (
            sum +
            convertAmount(
              Number(debt.balance),
              debt.currency || baseCurrency,
              baseCurrency,
              rateSet
            )
          );
        },
        0
      );

      return `Your recorded outstanding debt totals ${formatCurrency(total, baseCurrency)}.`;
    }

    default:
      return "I can currently answer questions about recorded spending, income, category spending, recurring expenses and outstanding debt. Try asking one of those questions.";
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

      include: {
        messages: {
          orderBy: {
            createdAt: "asc",
          },
        },
      },
    });

  if (!conversation) {
    throw new Error("Conversation not found.");
  }

  return {
    success: true,
    conversation: {
      id: conversation.id,
      title: conversation.title,
    },
    messages: conversation.messages,
  };
}

export async function sendAIMessage(data) {
  const user = await getAuthenticatedUser();

  const input = z.object({
    conversationId: z.string().uuid().nullable().optional(),
    content: z.string().trim().min(1).max(1000),
  }).parse(data ?? {});

  try {
    let conversation = null;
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

      history = await db.assistantMessage.findMany({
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

      history.reverse();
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

    if (conversation.title === "New conversation") {
      const title =
        input.content.length > 55
          ? `${input.content.slice(0, 52)}...`
          : input.content;

      await db.assistantConversation.update({
        where: {
          id: conversation.id,
        },
        data: {
          title,
          updatedAt: new Date(),
        },
      });
    } else {
      await db.assistantConversation.update({
        where: {
          id: conversation.id,
        },
        data: {
          updatedAt: new Date(),
        },
      });
    }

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