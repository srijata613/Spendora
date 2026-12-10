"use server";

import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { z } from "zod";
import aj from "@/lib/arcjet";
import { request } from "@arcjet/next";

import { categorizeTransaction } from "@/lib/ai/categorize-transaction";
import { getLearnedCategory } from "@/lib/ai/learned-categorizer";

const MAX_TRANSACTION_AMOUNT = 9_999_999_999.99;
const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

const RECEIPT_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const transactionInputSchema = z
  .object({
    type: z.enum(["INCOME", "EXPENSE"]),

    amount: z.coerce
      .number()
      .finite()
      .positive()
      .max(MAX_TRANSACTION_AMOUNT),

    description: z
      .string()
      .trim()
      .max(500)
      .optional()
      .transform((value) => value || ""),

    date: z.coerce.date(),

    accountId: z.string().uuid(),

    category: z
      .string()
      .trim()
      .max(80)
      .optional()
      .transform((value) => value || undefined),

    isRecurring: z.boolean().default(false),

    recurringInterval: z
      .enum(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"])
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.isRecurring && !data.recurringInterval) {
      ctx.addIssue({
        code: "custom",
        message:
          "A recurring interval is required for recurring transactions.",
        path: ["recurringInterval"],
      });
    }
  });

const transactionFiltersSchema = z
  .object({
    accountId: z.string().uuid().optional(),

    type: z.enum(["INCOME", "EXPENSE"]).optional(),

    category: z.string().trim().max(80).optional(),

    startDate: z.coerce.date().optional(),

    endDate: z.coerce.date().optional(),
  })
  .superRefine((filters, ctx) => {
    if (
      filters.startDate &&
      filters.endDate &&
      filters.startDate > filters.endDate
    ) {
      ctx.addIssue({
        code: "custom",
        message: "The start date must be before the end date.",
        path: ["endDate"],
      });
    }
  });

const serializeTransaction = (transaction) => ({
  ...transaction,
  amount: Number(transaction.amount),
});

const getSignedAmount = (type, amount) =>
  type === "EXPENSE" ? -Number(amount) : Number(amount);

async function getAuthenticatedUser() {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("Unauthorized");
  }

  const user = await db.user.findUnique({
    where: { clerkUserId: userId },
  });

  if (!user) {
    throw new Error("User not found");
  }

  return {
    user,
    clerkUserId: userId,
  };
}

async function findWritableAccount(client, accountId, userId) {
  return client.account.findFirst({
    where: {
      id: accountId,
      OR: [
        { userId },
        {
          members: {
            some: { userId },
          },
        },
      ],
    },
  });
}

// CREATE TRANSACTION

export async function createTransaction(data) {
  const { user, clerkUserId } = await getAuthenticatedUser();

  const input = transactionInputSchema.parse(data ?? {});

  try {
    const req = await request();

    const decision = await aj.protect(req, {
      userId: clerkUserId,
      requested: 1,
    });

    if (decision.isDenied()) {
      if (decision.reason.isRateLimit()) {
        throw new Error(
          "Too many requests. Please try again later."
        );
      }

      throw new Error("Request blocked");
    }

    let category = input.category;

    if (!category && input.description) {
      category =
        (await getLearnedCategory(
          user.id,
          input.description
        )) ||
        categorizeTransaction(input.description) ||
        (input.type === "INCOME"
          ? "other-income"
          : "other-expense");
    }

    if (!category) {
      category =
        input.type === "INCOME"
          ? "other-income"
          : "other-expense";
    }

    const balanceChange = getSignedAmount(
      input.type,
      input.amount
    );

    const transaction = await db.$transaction(async (tx) => {
      const account = await findWritableAccount(
        tx,
        input.accountId,
        user.id
      );

      if (!account) {
        throw new Error(
          "Account not found or you do not have access to it."
        );
      }

      const created = await tx.transaction.create({
        data: {
          type: input.type,
          amount: input.amount,
          description: input.description,
          date: input.date,
          category,

          isRecurring: input.isRecurring,

          recurringInterval: input.isRecurring
            ? input.recurringInterval
            : null,

          nextRecurringDate: input.isRecurring
            ? calculateNextRecurringDate(
                input.date,
                input.recurringInterval
              )
            : null,

          userId: user.id,
          accountId: account.id,
        },
      });

      await tx.account.update({
        where: { id: account.id },
        data: {
          balance: {
            increment: balanceChange,
          },
        },
      });

      return created;
    });

    revalidatePath("/dashboard");
    revalidatePath(`/account/${transaction.accountId}`);
    revalidatePath("/transaction");

    return {
      success: true,
      data: serializeTransaction(transaction),
    };
  } catch (error) {
    console.error("Create transaction failed:", error);

    throw new Error(
      error.message || "Could not create transaction."
    );
  }
}

// GET SINGLE TRANSACTION

export async function getTransaction(id) {
  const { user } = await getAuthenticatedUser();

  const safeId = z.string().uuid().parse(id);

  const transaction = await db.transaction.findFirst({
    where: {
      id: safeId,
      userId: user.id,
    },
  });

  if (!transaction) {
    throw new Error("Transaction not found");
  }

  return serializeTransaction(transaction);
}

// UPDATE TRANSACTION

export async function updateTransaction(id, data) {
  const { user } = await getAuthenticatedUser();

  const safeId = z.string().uuid().parse(id);

  const input = transactionInputSchema.parse(data ?? {});

  try {
    const transaction = await db.$transaction(async (tx) => {
      const original = await tx.transaction.findFirst({
        where: {
          id: safeId,
          userId: user.id,
        },
      });

      if (!original) {
        throw new Error("Transaction not found");
      }

      const originalAccount = await findWritableAccount(
        tx,
        original.accountId,
        user.id
      );

      if (!originalAccount) {
        throw new Error(
          "You no longer have access to the transaction's original account."
        );
      }

      const targetAccount = await findWritableAccount(
        tx,
        input.accountId,
        user.id
      );

      if (!targetAccount) {
        throw new Error(
          "Account not found or you do not have access to it."
        );
      }

      let category = input.category || original.category;

      if (!category) {
        category =
          input.type === "INCOME"
            ? "other-income"
            : "other-expense";
      }

      const oldBalanceChange = getSignedAmount(
        original.type,
        original.amount
      );

      const newBalanceChange = getSignedAmount(
        input.type,
        input.amount
      );

      if (original.accountId === targetAccount.id) {
        await tx.account.update({
          where: { id: targetAccount.id },
          data: {
            balance: {
              increment:
                newBalanceChange - oldBalanceChange,
            },
          },
        });
      } else {
        await tx.account.update({
          where: { id: original.accountId },
          data: {
            balance: {
              increment: -oldBalanceChange,
            },
          },
        });

        await tx.account.update({
          where: { id: targetAccount.id },
          data: {
            balance: {
              increment: newBalanceChange,
            },
          },
        });
      }

      const updated = await tx.transaction.update({
        where: { id: safeId },
        data: {
          type: input.type,
          amount: input.amount,
          description: input.description,
          date: input.date,
          category,
          accountId: targetAccount.id,

          isRecurring: input.isRecurring,

          recurringInterval: input.isRecurring
            ? input.recurringInterval
            : null,

          nextRecurringDate: input.isRecurring
            ? calculateNextRecurringDate(
                input.date,
                input.recurringInterval
              )
            : null,
        },
      });

      return {
        updated,
        previousAccountId: original.accountId,
      };
    });

    revalidatePath("/dashboard");

    revalidatePath(
      `/account/${transaction.updated.accountId}`
    );

    if (
      transaction.previousAccountId !==
      transaction.updated.accountId
    ) {
      revalidatePath(
        `/account/${transaction.previousAccountId}`
      );
    }

    revalidatePath("/transaction");

    return {
      success: true,
      data: serializeTransaction(transaction.updated),
    };
  } catch (error) {
    console.error("Update transaction failed:", error);

    throw new Error(
      error.message || "Could not update transaction."
    );
  }
}

// GET USER TRANSACTIONS

export async function getUserTransactions(query = {}) {
  const { user } = await getAuthenticatedUser();

  const filters = transactionFiltersSchema.parse(query ?? {});

  const date = {};

  if (filters.startDate) {
    date.gte = filters.startDate;
  }

  if (filters.endDate) {
    date.lte = filters.endDate;
  }

  const transactions = await db.transaction.findMany({
    where: {
      userId: user.id,

      ...(filters.accountId
        ? { accountId: filters.accountId }
        : {}),

      ...(filters.type
        ? { type: filters.type }
        : {}),

      ...(filters.category
        ? { category: filters.category }
        : {}),

      ...(Object.keys(date).length
        ? { date }
        : {}),
    },

    include: {
      account: true,
    },

    orderBy: {
      date: "desc",
    },
  });

  return {
    success: true,

    data: transactions.map((transaction) => ({
      ...serializeTransaction(transaction),

      account: transaction.account
        ? {
            ...transaction.account,
            balance: Number(transaction.account.balance),
          }
        : null,
    })),
  };
}

// SCAN RECEIPT

export async function scanReceipt(file) {
  const { clerkUserId } = await getAuthenticatedUser();

  if (!file || typeof file.arrayBuffer !== "function") {
    throw new Error("Please select a valid image file.");
  }

  if (!RECEIPT_MIME_TYPES.has(file.type)) {
    throw new Error(
      "Only JPG, PNG, and WebP receipt images are supported."
    );
  }

  if (
    !Number.isFinite(file.size) ||
    file.size <= 0 ||
    file.size > RECEIPT_MAX_BYTES
  ) {
    throw new Error(
      "Receipt images must be smaller than 5 MB."
    );
  }

  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      "Receipt scanning is not configured. Please contact support."
    );
  }

  try {
    const req = await request();

    const decision = await aj.protect(req, {
      userId: clerkUserId,
      requested: 1,
    });

    if (decision.isDenied()) {
      throw new Error(
        "Receipt scanning limit reached. Please try again later."
      );
    }

    const genAI = new GoogleGenerativeAI(
      process.env.GEMINI_API_KEY
    );

    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
    });

    const arrayBuffer = await file.arrayBuffer();

    const base64String = Buffer.from(arrayBuffer).toString(
      "base64"
    );

    const prompt = `
Analyze this receipt image and extract the following information.

Return only valid JSON with:
amount, date, description, merchantName, and category.

If the image is not a receipt, return an empty JSON object.

Allowed categories:
housing, transportation, groceries, utilities, entertainment,
food, shopping, healthcare, education, personal, travel,
insurance, gifts, bills, other-expense.
`;

    const result = await model.generateContent({
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },

            {
              inlineData: {
                mimeType: file.type,
                data: base64String,
              },
            },
          ],
        },
      ],
    });

    const responseText = result.response
      .text()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    const raw = JSON.parse(responseText);

    const receipt = z
      .object({
        amount: z.coerce
          .number()
          .finite()
          .positive()
          .max(MAX_TRANSACTION_AMOUNT),

        date: z.coerce.date(),

        description: z
          .string()
          .trim()
          .max(500)
          .optional()
          .default(""),

        merchantName: z
          .string()
          .trim()
          .max(120)
          .optional()
          .default(""),

        category: z
          .enum([
            "housing",
            "transportation",
            "groceries",
            "utilities",
            "entertainment",
            "food",
            "shopping",
            "healthcare",
            "education",
            "personal",
            "travel",
            "insurance",
            "gifts",
            "bills",
            "other-expense",
          ])
          .optional()
          .default("other-expense"),
      })
      .parse(raw);

    return {
      amount: receipt.amount,
      date: receipt.date.toISOString(),

      description:
        receipt.description || receipt.merchantName,

      category: receipt.category,
      merchantName: receipt.merchantName,
    };
  } catch (error) {
    console.error("Receipt scanning failed:", error);

    throw new Error(
      error.message ||
        "Failed to scan receipt. Please try another image."
    );
  }
}

function calculateNextRecurringDate(startDate, interval) {
  const date = new Date(startDate);

  switch (interval) {
    case "DAILY":
      date.setDate(date.getDate() + 1);
      break;

    case "WEEKLY":
      date.setDate(date.getDate() + 7);
      break;

    case "MONTHLY":
      date.setMonth(date.getMonth() + 1);
      break;

    case "YEARLY":
      date.setFullYear(date.getFullYear() + 1);
      break;
  }

  return date;
}