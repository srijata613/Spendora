
"use server";

import { db } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  calculateNetWorthForUser,
} from "@/lib/net-worth-service";

const MAX_AMOUNT = 9_999_999_999.99;

const currencies = ["USD", "INR", "EUR", "GBP"];

const assetCategories = [
  "STOCKS",
  "MUTUAL_FUNDS",
  "INVESTMENTS",
  "REAL_ESTATE",
  "VEHICLE",
  "GOLD",
  "VALUABLES",
  "OTHER",
];

const liabilityCategories = [
  "MORTGAGE",
  "VEHICLE_LOAN",
  "TAX",
  "OTHER",
];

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

const currencySchema = z.enum(currencies);

const optionalAmountSchema = z.preprocess(
  (value) =>
    value === "" || value === null || value === undefined
      ? null
      : Number(value),
  z.number().finite().min(0).max(MAX_AMOUNT).nullable()
);

const optionalRateSchema = z.preprocess(
  (value) =>
    value === "" || value === null || value === undefined
      ? null
      : Number(value),
  z.number().finite().min(0).max(1000).nullable()
);

const optionalDateSchema = z.preprocess(
  (value) =>
    value === "" || value === null || value === undefined
      ? null
      : value,
  z.coerce.date().nullable()
);

const assetSchema = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.enum(assetCategories),
  description: z.string().trim().max(1000).optional().nullable(),
  purchaseValue: optionalAmountSchema,
  currentValue: z.coerce
    .number()
    .finite()
    .min(0)
    .max(MAX_AMOUNT),
  currency: currencySchema,
  acquiredAt: optionalDateSchema,
});

const liabilitySchema = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.enum(liabilityCategories),
  balance: z.coerce
    .number()
    .finite()
    .min(0)
    .max(MAX_AMOUNT),
  currency: currencySchema,
  interestRate: optionalRateSchema,
  dueDate: optionalDateSchema,
  notes: z.string().trim().max(1000).optional().nullable(),
});

export async function getNetWorthPageData() {
  const user = await getAuthenticatedUser();

  const [
    assets,
    manualLiabilities,
    debts,
    accounts,
  ] = await Promise.all([
    db.asset.findMany({
      where: {
        userId: user.id,
        isActive: true,
      },
      include: {
        valuations: {
          orderBy: { valuedAt: "desc" },
          take: 6,
        },
      },
      orderBy: { updatedAt: "desc" },
    }),

    db.manualLiability.findMany({
      where: {
        userId: user.id,
        isActive: true,
      },
      include: {
        valuations: {
          orderBy: { valuedAt: "desc" },
          take: 6,
        },
      },
      orderBy: { updatedAt: "desc" },
    }),

    db.debt.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    }),

    db.account.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        name: true,
        balance: true,
        currency: true,
        type: true,
        isDefault: true,
      },
      orderBy: { isDefault: "desc" },
    }),
  ]);

  let overview = null;
  let conversionAvailable = true;
  let conversionError = null;

  try {
    // This is a read operation. Monthly snapshots are created
    // separately by the scheduled snapshot function.
    overview = await calculateNetWorthForUser(
      user.id,
      { saveSnapshot: false }
    );
  } catch (error) {
    conversionAvailable = false;

    conversionError =
      "Current exchange rates could not be verified. Combined net worth is temporarily unavailable.";

    console.error(
      "Net worth calculation failed:",
      error
    );
  }

  // Fetch the most recent 24 snapshots, then reverse them
  // so charts receive chronological data.
  const snapshotRecords = await db.netWorthSnapshot.findMany({
    where: {
      userId: user.id,
      currency: user.baseCurrency || "USD",
    },
    orderBy: {
      monthStart: "desc",
    },
    take: 24,
  });

  const snapshots = snapshotRecords.reverse();

  return {
    currency: user.baseCurrency || "USD",
    overview,
    conversionAvailable,
    conversionError,

    assets: assets.map((asset) => ({
      ...asset,

      purchaseValue:
        asset.purchaseValue === null
          ? null
          : Number(asset.purchaseValue),

      currentValue: Number(asset.currentValue),

      valuations: asset.valuations.map((valuation) => ({
        ...valuation,
        value: Number(valuation.value),
      })),
    })),

    manualLiabilities: manualLiabilities.map(
      (liability) => ({
        ...liability,

        balance: Number(liability.balance),

        interestRate:
          liability.interestRate === null
            ? null
            : Number(liability.interestRate),

        valuations: liability.valuations.map(
          (valuation) => ({
            ...valuation,
            balance: Number(valuation.balance),
          })
        ),
      })
    ),

    debts: debts.map((debt) => ({
      ...debt,
      balance: Number(debt.balance),
      minimumPayment: Number(debt.minimumPayment),
    })),

    accounts: accounts.map((account) => ({
      ...account,
      balance: Number(account.balance),
    })),

    snapshots: snapshots.map((snapshot) => ({
      ...snapshot,
      totalAssets: Number(snapshot.totalAssets),
      totalLiabilities: Number(snapshot.totalLiabilities),
      netWorth: Number(snapshot.netWorth),
    })),
  };
}

export async function createAsset(data) {
  try {
    const user = await getAuthenticatedUser();
    const input = assetSchema.parse(data ?? {});

    const asset = await db.$transaction(async (tx) => {
      const created = await tx.asset.create({
        data: {
          ...input,
          userId: user.id,
          description: input.description || null,
          acquiredAt: input.acquiredAt || null,
          purchaseValue: input.purchaseValue ?? null,
          lastValuedAt: new Date(),
        },
      });

      await tx.assetValuation.create({
        data: {
          assetId: created.id,
          value: input.currentValue,
          currency: input.currency,
          note: "Initial valuation",
        },
      });

      return created;
    });

    revalidatePath("/net-worth");

    return {
      success: true,
      asset: {
        ...asset,
        currentValue: Number(asset.currentValue),
        purchaseValue:
          asset.purchaseValue === null
            ? null
            : Number(asset.purchaseValue),
      },
    };
  } catch (error) {
    console.error("Create asset failed:", error);

    return {
      success: false,
      error: error.message || "Could not create asset.",
    };
  }
}

export async function updateAssetDetails(id, data) {
  const user = await getAuthenticatedUser();
  const safeId = z.string().uuid().parse(id);

  const input = z.object({
    name: z.string().trim().min(1).max(100),
    category: z.enum(assetCategories),
    description: z.string().trim().max(1000).optional().nullable(),
  }).parse(data ?? {});

  const result = await db.asset.updateMany({
    where: {
      id: safeId,
      userId: user.id,
      isActive: true,
    },
    data: {
      name: input.name,
      category: input.category,
      description: input.description || null,
    },
  });

  if (result.count !== 1) {
    throw new Error("Asset not found.");
  }

  revalidatePath("/net-worth");

  return { success: true };
}

export async function updateAssetValuation(
  id,
  value,
  note
) {
  const user = await getAuthenticatedUser();
  const safeId = z.string().uuid().parse(id);

  const safeValue = z.coerce
    .number()
    .finite()
    .min(0)
    .max(MAX_AMOUNT)
    .parse(value);

  const safeNote = z
    .string()
    .trim()
    .max(200)
    .optional()
    .nullable()
    .parse(note);

  const result = await db.$transaction(async (tx) => {
    const asset = await tx.asset.findFirst({
      where: {
        id: safeId,
        userId: user.id,
        isActive: true,
      },
      select: {
        id: true,
        currency: true,
      },
    });

    if (!asset) {
      throw new Error("Asset not found.");
    }

    await tx.asset.update({
      where: { id: asset.id },
      data: {
        currentValue: safeValue,
        lastValuedAt: new Date(),
      },
    });

    return tx.assetValuation.create({
      data: {
        assetId: asset.id,
        value: safeValue,
        currency: asset.currency,
        note: safeNote || null,
      },
    });
  });

  revalidatePath("/net-worth");

  return {
    success: true,
    valuation: {
      ...result,
      value: Number(result.value),
    },
  };
}

export async function archiveAsset(id) {
  const user = await getAuthenticatedUser();
  const safeId = z.string().uuid().parse(id);

  const result = await db.asset.updateMany({
    where: {
      id: safeId,
      userId: user.id,
      isActive: true,
    },
    data: {
      isActive: false,
    },
  });

  if (result.count !== 1) {
    throw new Error("Asset not found.");
  }

  revalidatePath("/net-worth");

  return { success: true };
}

export async function createManualLiability(data) {
  try {
    const user = await getAuthenticatedUser();
    const input = liabilitySchema.parse(data ?? {});

    const liability = await db.$transaction(async (tx) => {
      const created = await tx.manualLiability.create({
        data: {
          ...input,
          userId: user.id,
          interestRate: input.interestRate ?? null,
          dueDate: input.dueDate || null,
          notes: input.notes || null,
        },
      });

      await tx.liabilityValuation.create({
        data: {
          liabilityId: created.id,
          balance: input.balance,
          currency: input.currency,
          note: "Initial liability balance",
        },
      });

      return created;
    });

    revalidatePath("/net-worth");
    revalidatePath("/calendar");

    return {
      success: true,
      liability: {
        ...liability,
        balance: Number(liability.balance),
      },
    };
  } catch (error) {
    console.error(
      "Create manual liability failed:",
      error
    );

    return {
      success: false,
      error:
        error.message || "Could not create liability.",
    };
  }
}

export async function updateManualLiabilityBalance(
  id,
  balance,
  note
) {
  const user = await getAuthenticatedUser();
  const safeId = z.string().uuid().parse(id);

  const safeBalance = z.coerce
    .number()
    .finite()
    .min(0)
    .max(MAX_AMOUNT)
    .parse(balance);

  const safeNote = z
    .string()
    .trim()
    .max(200)
    .optional()
    .nullable()
    .parse(note);

  const valuation = await db.$transaction(async (tx) => {
    const liability = await tx.manualLiability.findFirst({
      where: {
        id: safeId,
        userId: user.id,
        isActive: true,
      },
      select: {
        id: true,
        currency: true,
      },
    });

    if (!liability) {
      throw new Error("Liability not found.");
    }

    await tx.manualLiability.update({
      where: { id: liability.id },
      data: {
        balance: safeBalance,
      },
    });

    return tx.liabilityValuation.create({
      data: {
        liabilityId: liability.id,
        balance: safeBalance,
        currency: liability.currency,
        note: safeNote || null,
      },
    });
  });

  revalidatePath("/net-worth");
  revalidatePath("/calendar");

  return {
    success: true,
    valuation: {
      ...valuation,
      balance: Number(valuation.balance),
    },
  };
}

export async function archiveManualLiability(id) {
  const user = await getAuthenticatedUser();
  const safeId = z.string().uuid().parse(id);

  const result = await db.manualLiability.updateMany({
    where: {
      id: safeId,
      userId: user.id,
      isActive: true,
    },
    data: {
      isActive: false,
    },
  });

  if (result.count !== 1) {
    throw new Error("Liability not found.");
  }

  revalidatePath("/net-worth");
  revalidatePath("/calendar");

  return { success: true };
}