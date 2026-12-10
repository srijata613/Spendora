
"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { parseFinanceIntent } from "@/lib/ai/intent-parser";
import {
  convertAmount,
  getExchangeRatesToBase,
} from "@/lib/currency";
import { formatCurrency } from "@/lib/currency-format";
import { z } from "zod";

export async function askFinanceAI(question) {
  const { userId } = await auth();

  if (!userId) {
    return "Please sign in to use Spendora AI.";
  }

  const user = await db.user.findUnique({
    where: { clerkUserId: userId },
    select: {
      id: true,
      baseCurrency: true,
    },
  });

  if (!user) {
    return "Your Spendora profile could not be found.";
  }

  const baseCurrency = user.baseCurrency || "USD";

  try {
    const safeQuestion = z
      .string()
      .trim()
      .min(1)
      .max(1000)
      .parse(question);

    const intent = await parseFinanceIntent(safeQuestion);

    switch (intent.intent) {
      case "category_spending":
      case "total_spending":
      case "total_income": {
        const transactions = await db.transaction.findMany({
          where: {
            userId: user.id,
            type: intent.intent === "total_income"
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
              select: { currency: true },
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
            const currency =
              transaction.account?.currency || baseCurrency;

            return sum + convertAmount(
              Number(transaction.amount),
              currency,
              baseCurrency,
              rateSet
            );
          },
          0
        );

        if (intent.intent === "category_spending") {
          return `You spent ${formatCurrency(total, baseCurrency)} on ${intent.category}.`;
        }

        if (intent.intent === "total_income") {
          return `Your recorded total income is ${formatCurrency(total, baseCurrency)}.`;
        }

        return `Your recorded total spending is ${formatCurrency(total, baseCurrency)}.`;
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

        return `You have ${count} active recurring expenses. This includes subscriptions and other recurring payments.`;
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
          (sum, debt) => sum + convertAmount(
            Number(debt.balance),
            debt.currency || baseCurrency,
            baseCurrency,
            rateSet
          ),
          0
        );

        return `Your recorded outstanding debt is ${formatCurrency(total, baseCurrency)}.`;
      }

      default:
        return "I couldn't answer that financial question yet. Try asking about spending, income, a category, recurring expenses or debt.";
    }
  } catch (error) {
    console.error(
      "Spendora AI financial lookup failed:",
      error
    );

    return "I couldn't safely calculate that because the required exchange-rate data is currently unavailable. Please try again later.";
  }
}
