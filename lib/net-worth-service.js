
import "server-only";

import { db } from "@/lib/prisma";
import {
  convertAmount,
  getExchangeRatesToBase,
} from "@/lib/currency";

export async function calculateNetWorthForUser(
  userId,
  { saveSnapshot = false } = {}
) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      baseCurrency: true,
    },
  });

  if (!user) {
    throw new Error("User not found.");
  }

  const baseCurrency = user.baseCurrency || "USD";

  const [
    accounts,
    assets,
    debts,
    manualLiabilities,
  ] = await Promise.all([
    // Only owned accounts. Shared accounts are not counted
    // as assets belonging to every member.
    db.account.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        balance: true,
        currency: true,
      },
    }),

    db.asset.findMany({
      where: {
        userId,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        category: true,
        currentValue: true,
        currency: true,
      },
    }),

    // Existing P1 debt tracker is the source of these liabilities.
    db.debt.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        balance: true,
        currency: true,
      },
    }),

    db.manualLiability.findMany({
      where: {
        userId,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        category: true,
        balance: true,
        currency: true,
      },
    }),
  ]);

  const currencies = [
    ...accounts.map(
      (account) => account.currency || baseCurrency
    ),
    ...assets.map(
      (asset) => asset.currency || baseCurrency
    ),
    ...debts.map(
      (debt) => debt.currency || baseCurrency
    ),
    ...manualLiabilities.map(
      (liability) => liability.currency || baseCurrency
    ),
  ];

  const rateSet = await getExchangeRatesToBase(
    baseCurrency,
    currencies
  );

  const convertedAccounts = accounts.map((account) => {
    const currency = account.currency || baseCurrency;
    const originalBalance = Number(account.balance);

    const converted = convertAmount(
      originalBalance,
      currency,
      baseCurrency,
      rateSet
    );

    return {
      id: account.id,
      name: account.name,
      originalBalance,
      currency,
      convertedBalance: Number(converted.toFixed(2)),
    };
  });

  const convertedAssets = assets.map((asset) => {
    const currency = asset.currency || baseCurrency;

    const value = convertAmount(
      Number(asset.currentValue),
      currency,
      baseCurrency,
      rateSet
    );

    return {
      id: asset.id,
      name: asset.name,
      category: asset.category,
      originalValue: Number(asset.currentValue),
      currency,
      convertedValue: Number(value.toFixed(2)),
    };
  });

  const convertedDebts = debts.map((debt) => {
    const currency = debt.currency || baseCurrency;

    const value = convertAmount(
      Number(debt.balance),
      currency,
      baseCurrency,
      rateSet
    );

    return {
      id: debt.id,
      name: debt.name,
      originalBalance: Number(debt.balance),
      currency,
      convertedBalance: Number(value.toFixed(2)),
    };
  });

  const convertedManualLiabilities =
    manualLiabilities.map((liability) => {
      const currency =
        liability.currency || baseCurrency;

      const value = convertAmount(
        Number(liability.balance),
        currency,
        baseCurrency,
        rateSet
      );

      return {
        id: liability.id,
        name: liability.name,
        category: liability.category,
        originalBalance: Number(liability.balance),
        currency,
        convertedBalance: Number(value.toFixed(2)),
      };
    });

  // A negative bank balance represents an overdraft liability,
  // not a positive asset.
  const positiveAccountAssets =
    convertedAccounts.reduce(
      (sum, account) =>
        sum + Math.max(account.convertedBalance, 0),
      0
    );

  const accountOverdrafts =
    convertedAccounts.reduce(
      (sum, account) =>
        sum + Math.max(-account.convertedBalance, 0),
      0
    );

  const nonCashAssets = convertedAssets.reduce(
    (sum, asset) =>
      sum + asset.convertedValue,
    0
  );

  const existingDebtTotal = convertedDebts.reduce(
    (sum, debt) =>
      sum + debt.convertedBalance,
    0
  );

  const manualLiabilityTotal =
    convertedManualLiabilities.reduce(
      (sum, liability) =>
        sum + liability.convertedBalance,
      0
    );

  const totalAssets = Number(
    (positiveAccountAssets + nonCashAssets).toFixed(2)
  );

  const totalLiabilities = Number(
    (
      accountOverdrafts +
      existingDebtTotal +
      manualLiabilityTotal
    ).toFixed(2)
  );

  const netWorth = Number(
    (totalAssets - totalLiabilities).toFixed(2)
  );

  const monthStart = new Date(
    Date.UTC(
      new Date().getUTCFullYear(),
      new Date().getUTCMonth(),
      1
    )
  );

  const details = {
    accounts: convertedAccounts,
    assets: convertedAssets,
    debts: convertedDebts,
    manualLiabilities: convertedManualLiabilities,
    accountOverdrafts: Number(
      accountOverdrafts.toFixed(2)
    ),
    positiveAccountAssets: Number(
      positiveAccountAssets.toFixed(2)
    ),
  };

  let snapshot = null;

  if (saveSnapshot) {
    snapshot = await db.netWorthSnapshot.upsert({
      where: {
        userId_monthStart: {
          userId,
          monthStart,
        },
      },
      update: {
        totalAssets,
        totalLiabilities,
        netWorth,
        currency: baseCurrency,
        details,
      },
      create: {
        userId,
        monthStart,
        totalAssets,
        totalLiabilities,
        netWorth,
        currency: baseCurrency,
        details,
      },
    });
  }

  return {
    currency: baseCurrency,
    rateDate: rateSet.rateDate,

    totalAssets,
    totalLiabilities,
    netWorth,

    accountAssets: Number(
      positiveAccountAssets.toFixed(2)
    ),

    nonCashAssets: Number(
      nonCashAssets.toFixed(2)
    ),

    accountOverdrafts: Number(
      accountOverdrafts.toFixed(2)
    ),

    existingDebtTotal: Number(
      existingDebtTotal.toFixed(2)
    ),

    manualLiabilityTotal: Number(
      manualLiabilityTotal.toFixed(2)
    ),

    details,
    snapshot,
  };
}

export async function createNetWorthSnapshotForUser(userId) {
  return calculateNetWorthForUser(userId, {
    saveSnapshot: true,
  });
}