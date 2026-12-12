"use server";

import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/prisma";
import { z } from "zod";

const serializeTransaction = (transaction) => ({
  ...transaction,
  amount: Number(transaction.amount),
});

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

  return { user };
}

const globalTransactionFiltersSchema = z
  .object({
    page: z.coerce
      .number()
      .int()
      .min(1)
      .max(100000)
      .default(1),

    pageSize: z.coerce
      .number()
      .int()
      .min(5)
      .max(100)
      .default(20),

    search: z.string().trim().max(120).default(""),

    accountId: z.string().uuid().optional(),

    type: z.enum(["INCOME", "EXPENSE"]).optional(),

    status: z
      .enum(["PENDING", "COMPLETED", "FAILED"])
      .optional(),

    category: z.string().trim().max(80).optional(),

    startDate: z.coerce.date().optional(),

    endDate: z.coerce.date().optional(),

    minAmount: z.coerce
      .number()
      .finite()
      .min(0)
      .optional(),

    maxAmount: z.coerce
      .number()
      .finite()
      .min(0)
      .optional(),

    sortBy: z
      .enum([
        "date",
        "amount",
        "description",
        "category",
        "status",
      ])
      .default("date"),

    sortDirection: z
      .enum(["asc", "desc"])
      .default("desc"),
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
        message: "Start date must be before end date.",
        path: ["endDate"],
      });
    }

    if (
      filters.minAmount !== undefined &&
      filters.maxAmount !== undefined &&
      filters.minAmount > filters.maxAmount
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Minimum amount cannot exceed maximum amount.",
        path: ["maxAmount"],
      });
    }
  });

export async function getGlobalTransactions(query = {}) {
  const { user } = await getAuthenticatedUser();

  const filters = globalTransactionFiltersSchema.parse(
    query ?? {}
  );

  const dateFilter = {};

  if (filters.startDate) {
    dateFilter.gte = filters.startDate;
  }

  if (filters.endDate) {
    const inclusiveEnd = new Date(filters.endDate);

    inclusiveEnd.setUTCHours(23, 59, 59, 999);

    dateFilter.lte = inclusiveEnd;
  }

  const amountFilter = {};

  if (filters.minAmount !== undefined) {
    amountFilter.gte = filters.minAmount;
  }

  if (filters.maxAmount !== undefined) {
    amountFilter.lte = filters.maxAmount;
  }

  // A user can see:
  // 1. Transactions they created.
  // 2. Transactions belonging to accounts they own.
  // 3. Transactions belonging to accounts shared with them.
  //
  // Editing and deletion permissions are handled separately.
  const conditions = [
    {
      OR: [
        { userId: user.id },
        {
          account: {
            userId: user.id,
          },
        },
        {
          account: {
            members: {
              some: {
                userId: user.id,
              },
            },
          },
        },
      ],
    },
  ];

  if (filters.accountId) {
    conditions.push({
      accountId: filters.accountId,
    });
  }

  if (filters.type) {
    conditions.push({
      type: filters.type,
    });
  }

  if (filters.status) {
    conditions.push({
      status: filters.status,
    });
  }

  if (filters.category) {
    conditions.push({
      category: filters.category,
    });
  }

  if (Object.keys(dateFilter).length) {
    conditions.push({
      date: dateFilter,
    });
  }

  if (Object.keys(amountFilter).length) {
    conditions.push({
      amount: amountFilter,
    });
  }

  if (filters.search) {
    conditions.push({
      OR: [
        {
          description: {
            contains: filters.search,
            mode: "insensitive",
          },
        },
        {
          category: {
            contains: filters.search,
            mode: "insensitive",
          },
        },
        {
          account: {
            name: {
              contains: filters.search,
              mode: "insensitive",
            },
          },
        },
      ],
    });
  }

  const where = {
    AND: conditions,
  };

  const [
    transactions,
    total,
    completed,
    pending,
    failed,
  ] = await db.$transaction([
    db.transaction.findMany({
      where,

      include: {
        account: {
          select: {
            id: true,
            name: true,
            currency: true,
          },
        },
      },

      orderBy: [
        {
          [filters.sortBy]: filters.sortDirection,
        },
        {
          id: "desc",
        },
      ],

      skip: (filters.page - 1) * filters.pageSize,

      take: filters.pageSize,
    }),

    db.transaction.count({
      where,
    }),

    db.transaction.count({
      where: {
        AND: [
          where,
          {
            status: "COMPLETED",
          },
        ],
      },
    }),

    db.transaction.count({
      where: {
        AND: [
          where,
          {
            status: "PENDING",
          },
        ],
      },
    }),

    db.transaction.count({
      where: {
        AND: [
          where,
          {
            status: "FAILED",
          },
        ],
      },
    }),
  ]);

  return {
    success: true,

    data: transactions.map((transaction) => ({
      ...serializeTransaction(transaction),

      canEdit: transaction.userId === user.id,

      account: transaction.account,
    })),

    pagination: {
      page: filters.page,

      pageSize: filters.pageSize,

      total,

      totalPages: Math.max(
        1,
        Math.ceil(total / filters.pageSize)
      ),
    },

    summary: {
      completed,
      pending,
      failed,
    },
  };
}