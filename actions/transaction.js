"use server";

import { auth } from "@clerk/nextjs/server";
import { addRecurringInterval } from "@/lib/recurrence";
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
  .strict()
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

const transactionIdSchema = z.string().uuid();

const serializeTransaction = (transaction) => ({
  ...transaction,
  amount: Number(transaction.amount),
});

const toCents = (amount) => {
  const value = Number(amount);

  if (!Number.isFinite(value)) {
    throw new Error("Transaction amount must be a valid number.");
  }

  return Math.round((value + Number.EPSILON) * 100);
};

const getSignedAmountCents = (type, amount) => {
  const cents = toCents(amount);

  return type === "EXPENSE" ? -cents : cents;
};

const centsToDecimalString = (cents) => {
  if (!Number.isSafeInteger(cents)) {
    throw new Error("Invalid account balance adjustment.");
  }

  return (cents / 100).toFixed(2);
};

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

function accountAccessWhere(userId) {
  return {
    OR: [
      { userId },
      {
        members: {
          some: {
            userId,
            role: { in: ["OWNER", "MEMBER"] },
          },
        },
      },
    ],
  };
}

async function findWritableAccount(client, accountId, userId) {
  return client.account.findFirst({
    where: {
      id: accountId,
      ...accountAccessWhere(userId),
    },
  });
}

function validateReceiptSignature(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return false;
  }

  if (mimeType === "image/jpeg") {
    return (
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  if (mimeType === "image/png") {
    return (
      buffer.subarray(0, 8).equals(
        Buffer.from([
          0x89,
          0x50,
          0x4e,
          0x47,
          0x0d,
          0x0a,
          0x1a,
          0x0a,
        ])
      )
    );
  }

  if (mimeType === "image/webp") {
    return (
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    );
  }

  return false;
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

    // Newly created transactions are completed by default.
    // Therefore, they immediately affect the account balance.
    const balanceChange = getSignedAmountCents(
      input.type,
      input.amount
    );

    const nextRecurringDate = input.isRecurring
      ? addRecurringInterval(
          input.date,
          input.recurringInterval
        )
      : null;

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

          nextRecurringDate,

          lastProcessed: null,

          status: "COMPLETED",

          userId: user.id,
          accountId: account.id,
        },
      });

      await tx.account.update({
        where: { id: account.id },
        data: {
          balance: {
            increment: centsToDecimalString(balanceChange),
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

  const safeId = transactionIdSchema.parse(id);

  const transaction = await db.transaction.findFirst({
    where: {
      id: safeId,
      OR: [
        { userId: user.id },
        {
          account: {
            userId: user.id,
          },
        },
      ],
      account: accountAccessWhere(user.id),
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

  const safeId = transactionIdSchema.parse(id);

  const input = transactionInputSchema.parse(data ?? {});

  try {
    const nextRecurringDate = input.isRecurring
      ? addRecurringInterval(
          input.date,
          input.recurringInterval
        )
      : null;

    const transaction = await db.$transaction(async (tx) => {
      const original = await tx.transaction.findFirst({
        where: {
          id: safeId,
          OR: [
            { userId: user.id },
            {
              account: {
                userId: user.id,
              },
            },
          ],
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

      // Only COMPLETED transactions affect account balances.
      const wasCompleted =
        original.status === "COMPLETED";

      const oldBalanceChange = wasCompleted
        ? getSignedAmountCents(
            original.type,
            original.amount
          )
        : 0;

      const newBalanceChange = wasCompleted
        ? getSignedAmountCents(
            input.type,
            input.amount
          )
        : 0;

      // Optimistic concurrency check:
      // Prevent two simultaneous edits from applying the same
      // balance adjustment more than once.
      const updateResult = await tx.transaction.updateMany({
        where: {
          id: safeId,
          updatedAt: original.updatedAt,
          OR: [
            { userId: user.id },
            {
              account: {
                userId: user.id,
              },
            },
          ],
        },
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

          nextRecurringDate,

          lastProcessed: null,
        },
      });

      if (updateResult.count !== 1) {
        throw new Error(
          "This transaction was modified elsewhere. Refresh and try again."
        );
      }

      // Adjust balances only if the original transaction had
      // already affected an account balance.
      if (original.accountId === targetAccount.id) {
        if (wasCompleted) {
          await tx.account.update({
            where: { id: targetAccount.id },
            data: {
              balance: {
                increment: centsToDecimalString(
                  newBalanceChange - oldBalanceChange
                ),
              },
            },
          });
        }
      } else if (wasCompleted) {
        // Reverse the previous account effect.
        await tx.account.update({
          where: { id: original.accountId },
          data: {
            balance: {
              increment: centsToDecimalString(
                -oldBalanceChange
              ),
            },
          },
        });

        // Apply the updated transaction's effect to the new account.
        await tx.account.update({
          where: { id: targetAccount.id },
          data: {
            balance: {
              increment: centsToDecimalString(
                newBalanceChange
              ),
            },
          },
        });
      }

      const updated = await tx.transaction.findUnique({
        where: { id: safeId },
      });

      if (!updated) {
        throw new Error(
          "Updated transaction could not be retrieved."
        );
      }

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
      OR: [
        { userId: user.id },
        {
          account: {
            userId: user.id,
          },
        },
      ],
      account: accountAccessWhere(user.id),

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

    const arrayBuffer = await file.arrayBuffer();
    const imageBuffer = Buffer.from(arrayBuffer);

    // Validate the actual uploaded byte count.
    if (
      imageBuffer.length === 0 ||
      imageBuffer.length > RECEIPT_MAX_BYTES
    ) {
      throw new Error(
        "Receipt images must be smaller than 5 MB."
      );
    }

    // Check that the actual image signature matches the
    // declared MIME type.
    if (!validateReceiptSignature(imageBuffer, file.type)) {
      throw new Error(
        "The uploaded file does not appear to be a valid supported image."
      );
    }

    const genAI = new GoogleGenerativeAI(
      process.env.GEMINI_API_KEY
    );

    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
    });

    const base64String = imageBuffer.toString("base64");

    const prompt = `
Analyze this receipt image and extract the following information.

Return only valid JSON with:
amount, date, description, merchantName, and category.

If the image is not a receipt, return an empty JSON object.

Allowed categories:
housing, transportation, groceries, utilities, entertainment,
food, shopping, healthcare, education, personal, travel,
insurance, gifts, bills, other-expense.

Rules:
- Extract the final payable amount, not individual item prices.
- Do not invent missing amounts or dates.
- Use ISO date format (YYYY-MM-DD) when possible.
- Use the merchant name as the description if no description is available.
- Return a number for amount.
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