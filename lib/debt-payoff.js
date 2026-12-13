const toCents = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 100);

const fromCents = (value) =>
  Number((value / 100).toFixed(2));

export function calculateDebtPayoff({
  debts = [],
  strategy = "AVALANCHE",
  extraMonthlyPayment = 0,
  startDate = new Date(),
  maxMonths = 600,
}) {
  const extraCents = toCents(extraMonthlyPayment);

  if (
    !Number.isFinite(extraCents) ||
    extraCents < 0
  ) {
    return {
      available: false,
      reason: "Enter a valid extra monthly payment.",
    };
  }

  const balances = debts.map((debt) => ({
    id: debt.id,
    name: debt.name,
    balanceCents: toCents(debt.balance),
    minimumPaymentCents: toCents(debt.minimumPayment),
    interestRate: Number(debt.interestRate),
    payoffMonth: null,
  }));

  if (balances.length === 0) {
    return {
      available: false,
      reason: "Add a debt to calculate a repayment plan.",
    };
  }

  if (
    balances.some(
      (debt) =>
        !Number.isFinite(debt.balanceCents) ||
        debt.balanceCents < 0 ||
        !Number.isFinite(debt.minimumPaymentCents) ||
        debt.minimumPaymentCents < 0 ||
        !Number.isFinite(debt.interestRate) ||
        debt.interestRate < 0
    )
  ) {
    return {
      available: false,
      reason: "One or more debt records contain invalid values.",
    };
  }

  if (
    balances.every((debt) => debt.balanceCents === 0)
  ) {
    return {
      available: true,
      paidOff: true,
      months: 0,
      totalInterest: 0,
      totalPayments: 0,
      projectedPayoffDate: startDate,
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
  let previousTotal = balances.reduce(
    (sum, debt) => sum + debt.balanceCents,
    0
  );

  for (
    let month = 1;
    month <= maxMonths;
    month += 1
  ) {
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

    // Apply monthly interest before calculating payments.
    for (const debt of activeDebts) {
      const interest = Math.round(
        debt.balanceCents *
        (debt.interestRate / 100 / 12)
      );

      debt.balanceCents += interest;
      monthlyInterestCents += interest;
    }

    // Apply each active debt's minimum payment first.
    for (const debt of activeDebts) {
      const requestedPayment =
        debt.minimumPaymentCents;

      const actualPayment = Math.min(
        debt.balanceCents,
        requestedPayment
      );

      debt.balanceCents -= actualPayment;
      monthlyPaymentsCents += actualPayment;

      // Unused minimum payments become available for the
      // next priority debt once this debt is paid off.
      freedMinimumCents +=
        requestedPayment - actualPayment;

      if (
        debt.balanceCents === 0 &&
        debt.payoffMonth === null
      ) {
        debt.payoffMonth = month;
      }
    }

    // Roll the extra payment and freed minimum payments
    // into the highest-priority remaining debt.
    let extraPool =
      extraCents + freedMinimumCents;

    const priorityDebts = activeDebts
      .filter((debt) => debt.balanceCents > 0)
      .sort((a, b) => {
        if (strategy === "SNOWBALL") {
          return (
            a.balanceCents - b.balanceCents ||
            b.interestRate - a.interestRate
          );
        }

        return (
          b.interestRate - a.interestRate ||
          a.balanceCents - b.balanceCents
        );
      });

    for (const debt of priorityDebts) {
      if (extraPool <= 0) break;

      const payment = Math.min(
        debt.balanceCents,
        extraPool
      );

      debt.balanceCents -= payment;
      extraPool -= payment;
      monthlyPaymentsCents += payment;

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

    totalInterestCents += monthlyInterestCents;
    totalPaymentsCents += monthlyPaymentsCents;

    const projectedDate = new Date(
      startDate.getFullYear(),
      startDate.getMonth() + month,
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

    // Stop rather than producing hundreds of identical or
    // unhelpful rows when no payment is reducing any balance.
    if (
      monthlyPaymentsCents === 0 ||
      (
        endingBalanceCents >= startingBalanceCents &&
        endingBalanceCents >= previousTotal
      )
    ) {
      break;
    }

    previousTotal = endingBalanceCents;
  }

  const finalBalanceCents = balances.reduce(
    (sum, debt) => sum + debt.balanceCents,
    0
  );

  const paidOff = finalBalanceCents === 0;
  const lastScheduleEntry = schedule.at(-1);

  return {
    available: true,
    paidOff,
    months: schedule.length,
    totalInterest: fromCents(totalInterestCents),
    totalPayments: fromCents(totalPaymentsCents),
    projectedPayoffDate: paidOff
      ? lastScheduleEntry?.date || null
      : null,
    schedule,
    debts: balances.map((debt) => ({
      id: debt.id,
      name: debt.name,
      remainingBalance: fromCents(
        debt.balanceCents
      ),
      payoffMonth: debt.payoffMonth,
    })),
    reason: paidOff
      ? null
      : "The current payment settings do not fully repay every debt within the projection period. Review the minimum payments and extra payment amount.",
  };
}