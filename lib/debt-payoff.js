
const MAX_SAFE_CENTS = Number.MAX_SAFE_INTEGER;

function toCents(value) {
  const amount = Number(value);

  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("Debt amounts must be finite and non-negative.");
  }

  const cents = Math.round((amount + Number.EPSILON) * 100);

  if (!Number.isSafeInteger(cents)) {
    throw new Error("Debt amount is too large to calculate safely.");
  }

  return cents;
}

function fromCents(value) {
  return Number((value / 100).toFixed(2));
}

function compareDebtPriority(a, b, strategy) {
  if (strategy === "SNOWBALL") {
    return (
      a.balanceCents - b.balanceCents ||
      b.interestRate - a.interestRate ||
      a.name.localeCompare(b.name)
    );
  }

  return (
    b.interestRate - a.interestRate ||
    a.balanceCents - b.balanceCents ||
    a.name.localeCompare(b.name)
  );
}

export function calculateDebtPayoff({
  debts = [],
  strategy = "AVALANCHE",
  extraMonthlyPayment = 0,
  startDate = new Date(),
  maxMonths = 600,
}) {
  if (!["SNOWBALL", "AVALANCHE"].includes(strategy)) {
    return {
      available: false,
      reason: "Choose Snowball or Avalanche as the repayment strategy.",
    };
  }

  if (
    !Number.isInteger(maxMonths) ||
    maxMonths < 1 ||
    maxMonths > 1200
  ) {
    return {
      available: false,
      reason: "The projection period is invalid.",
    };
  }

  const start = new Date(startDate);

  if (Number.isNaN(start.getTime())) {
    return {
      available: false,
      reason: "The projection start date is invalid.",
    };
  }

  let extraCents;

  try {
    extraCents = toCents(extraMonthlyPayment);
  } catch (error) {
    return {
      available: false,
      reason: error.message,
    };
  }

  let balances;

  try {
    balances = debts.map((debt) => {
      const balanceCents = toCents(debt.balance);
      const minimumPaymentCents = toCents(
        debt.minimumPayment
      );
      const interestRate = Number(debt.interestRate);

      if (
        !Number.isFinite(interestRate) ||
        interestRate < 0 ||
        interestRate > 1000
      ) {
        throw new Error(
          `Invalid interest rate for ${debt.name || "a debt"}.`
        );
      }

      return {
        id: debt.id,
        name: String(debt.name || "Unnamed debt"),
        balanceCents,
        minimumPaymentCents,
        interestRate,
        payoffMonth: balanceCents === 0 ? 0 : null,
      };
    });
  } catch (error) {
    return {
      available: false,
      reason: error.message,
    };
  }

  if (balances.length === 0) {
    return {
      available: false,
      reason: "Add a debt to calculate a repayment plan.",
    };
  }

  const initialBalanceCents = balances.reduce(
    (sum, debt) => sum + debt.balanceCents,
    0
  );

  if (initialBalanceCents === 0) {
    return {
      available: true,
      paidOff: true,
      months: 0,
      totalInterest: 0,
      totalPayments: 0,
      projectedPayoffDate: start.toISOString(),
      schedule: [],
      debts: balances,
    };
  }

  if (
    extraCents === 0 &&
    balances.every(
      (debt) => debt.minimumPaymentCents === 0
    )
  ) {
    return {
      available: false,
      reason:
        "Set at least one minimum payment or an extra monthly payment.",
    };
  }

  const schedule = [];

  let totalInterestCents = 0;
  let totalPaymentsCents = 0;
  let calculationOverflow = false;

  for (let month = 1; month <= maxMonths; month += 1) {
    const activeDebts = balances.filter(
      (debt) => debt.balanceCents > 0
    );

    if (activeDebts.length === 0) break;

    const startingBalanceCents = activeDebts.reduce(
      (sum, debt) => sum + debt.balanceCents,
      0
    );

    let monthlyInterestCents = 0;
    let monthlyPaymentsCents = 0;
    let freedMinimumCents = 0;

    // 1. Accrue one month of interest at each debt's APR.
    for (const debt of activeDebts) {
      const interestCents = Math.round(
        debt.balanceCents *
        (debt.interestRate / 100 / 12)
      );

      if (
        !Number.isSafeInteger(interestCents) ||
        debt.balanceCents + interestCents > MAX_SAFE_CENTS
      ) {
        calculationOverflow = true;
        break;
      }

      debt.balanceCents += interestCents;
      monthlyInterestCents += interestCents;
    }

    if (calculationOverflow) break;

    // 2. Apply every debt's minimum payment.
    for (const debt of activeDebts) {
      const paymentCents = Math.min(
        debt.balanceCents,
        debt.minimumPaymentCents
      );

      debt.balanceCents -= paymentCents;
      monthlyPaymentsCents += paymentCents;

      // Any unused minimum payment is rolled into the
      // priority payment pool for this month.
      freedMinimumCents +=
        debt.minimumPaymentCents - paymentCents;

      if (
        debt.balanceCents === 0 &&
        debt.payoffMonth === null
      ) {
        debt.payoffMonth = month;
      }
    }

    // 3. Apply extra money and freed minimum payments
    // to the highest-priority remaining debt.
    let extraPoolCents =
      extraCents + freedMinimumCents;

    const priorityDebts = activeDebts
      .filter((debt) => debt.balanceCents > 0)
      .sort((a, b) =>
        compareDebtPriority(a, b, strategy)
      );

    for (const debt of priorityDebts) {
      if (extraPoolCents <= 0) break;

      const paymentCents = Math.min(
        debt.balanceCents,
        extraPoolCents
      );

      debt.balanceCents -= paymentCents;
      extraPoolCents -= paymentCents;
      monthlyPaymentsCents += paymentCents;

      if (
        debt.balanceCents === 0 &&
        debt.payoffMonth === null
      ) {
        debt.payoffMonth = month;
      }
    }

    const endingBalanceCents = balances.reduce(
      (sum, debt) => sum + debt.balanceCents,
      0
    );

    if (
      !Number.isSafeInteger(endingBalanceCents) ||
      !Number.isSafeInteger(
        totalInterestCents + monthlyInterestCents
      ) ||
      !Number.isSafeInteger(
        totalPaymentsCents + monthlyPaymentsCents
      )
    ) {
      calculationOverflow = true;
      break;
    }

    totalInterestCents += monthlyInterestCents;
    totalPaymentsCents += monthlyPaymentsCents;

    // First day of the projected payment month.
    const projectedDate = new Date(
      start.getFullYear(),
      start.getMonth() + month,
      1
    );

    schedule.push({
      month,
      date: projectedDate.toISOString(),
      startingBalance: fromCents(
        startingBalanceCents
      ),
      interest: fromCents(
        monthlyInterestCents
      ),
      payment: fromCents(
        monthlyPaymentsCents
      ),
      endingBalance: fromCents(
        endingBalanceCents
      ),
    });

    if (endingBalanceCents === 0) break;

    if (monthlyPaymentsCents === 0) break;
  }

  const finalBalanceCents = balances.reduce(
    (sum, debt) => sum + debt.balanceCents,
    0
  );

  const paidOff = finalBalanceCents === 0;
  const lastEntry = schedule.at(-1);

  const orderedDebts = [...balances].sort((a, b) => {
    if (a.payoffMonth === null) return 1;
    if (b.payoffMonth === null) return -1;
    return a.payoffMonth - b.payoffMonth;
  });

  return {
    available: !calculationOverflow,
    paidOff,
    months: schedule.length,
    totalInterest: fromCents(totalInterestCents),
    totalPayments: fromCents(totalPaymentsCents),
    remainingBalance: fromCents(finalBalanceCents),
    projectedPayoffDate: paidOff
      ? lastEntry?.date || start.toISOString()
      : null,
    schedule,
    debts: orderedDebts.map((debt) => ({
      id: debt.id,
      name: debt.name,
      remainingBalance: fromCents(
        debt.balanceCents
      ),
      payoffMonth: debt.payoffMonth,
    })),
    reason: calculationOverflow
      ? "The projection exceeded safe calculation limits. Review the debt balances and interest rates."
      : paidOff
        ? null
        : schedule.length >= maxMonths
          ? `The debts were not fully repaid within the ${maxMonths}-month projection period.`
          : "The current payment settings do not fully repay every debt. Review the minimum payments and extra monthly payment.",
  };
}
