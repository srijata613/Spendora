
import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

import { formatCurrency } from "@/lib/currency-format";

const DEFAULT_CURRENCY = "USD";

function toFiniteNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function formatMoney(amount, currency) {
  try {
    return formatCurrency(
      toFiniteNumber(amount),
      currency || DEFAULT_CURRENCY
    );
  } catch (error) {
    console.error("Currency formatting failed:", error);

    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: DEFAULT_CURRENCY,
    }).format(toFiniteNumber(amount));
  }
}

export default function EmailTemplate({
  userName = "",
  type = "monthly-report",
  data = {},
}) {
  const safeData =
    data && typeof data === "object" ? data : {};

  const currency = safeData.currency || DEFAULT_CURRENCY;
  const greeting = userName?.trim() || "there";

  const percentageUsed = toFiniteNumber(
    safeData.percentageUsed
  );

  const budgetAmount = toFiniteNumber(
    safeData.budgetAmount
  );

  const totalExpenses = toFiniteNumber(
    safeData.totalExpenses
  );

  const totalIncome = toFiniteNumber(
    safeData.stats?.totalIncome
  );

  const totalExpenseStats = toFiniteNumber(
    safeData.stats?.totalExpenses
  );

  const categories =
    safeData.stats?.byCategory &&
    typeof safeData.stats.byCategory === "object" &&
    !Array.isArray(safeData.stats.byCategory)
      ? safeData.stats.byCategory
      : {};

  const insights = Array.isArray(safeData.insights)
    ? safeData.insights.filter(
        (insight) => typeof insight === "string" && insight.trim()
      )
    : [];

  // MONTHLY REPORT

  if (type === "monthly-report") {
    const netSavings = totalIncome - totalExpenseStats;

    return (
      <Html>
        <Head />
        <Preview>Your Monthly Financial Report</Preview>

        <Body style={styles.body}>
          <Container style={styles.container}>
            <Heading style={styles.title}>
              Monthly Financial Report
            </Heading>

            <Text style={styles.text}>
              Hello {greeting},
            </Text>

            <Text style={styles.text}>
              Here’s your financial summary for{" "}
              {safeData.month || "this month"}:
            </Text>

            {/* MAIN STATS */}

            <Section style={styles.statsContainer}>
              <div style={styles.card}>
                <Text style={styles.cardLabel}>
                  Total Income
                </Text>

                <Text style={styles.incomeValue}>
                  {formatMoney(totalIncome, currency)}
                </Text>
              </div>

              <div style={styles.card}>
                <Text style={styles.cardLabel}>
                  Total Expenses
                </Text>

                <Text style={styles.expenseValue}>
                  {formatMoney(totalExpenseStats, currency)}
                </Text>
              </div>

              <div style={styles.card}>
                <Text style={styles.cardLabel}>
                  Net Savings
                </Text>

                <Text
                  style={
                    netSavings >= 0
                      ? styles.incomeValue
                      : styles.expenseValue
                  }
                >
                  {formatMoney(netSavings, currency)}
                </Text>
              </div>
            </Section>

            {/* CATEGORY BREAKDOWN */}

            {Object.keys(categories).length > 0 && (
              <Section style={styles.section}>
                <Heading style={styles.heading}>
                  Expenses by Category
                </Heading>

                {Object.entries(categories).map(
                  ([category, amount]) => (
                    <div key={category} style={styles.row}>
                      <Text style={styles.text}>
                        {category
                          .replace(/[-_]/g, " ")
                          .replace(/\b\w/g, (char) =>
                            char.toUpperCase()
                          )}
                      </Text>

                      <Text style={styles.amountText}>
                        {formatMoney(amount, currency)}
                      </Text>
                    </div>
                  )
                )}
              </Section>
            )}

            {/* AI INSIGHTS */}

            {insights.length > 0 && (
              <Section style={styles.section}>
                <Heading style={styles.heading}>
                  Spendora Insights
                </Heading>

                {insights.map((insight, index) => (
                  <Text key={index} style={styles.insight}>
                    • {insight}
                  </Text>
                ))}
              </Section>
            )}

            <Text style={styles.footer}>
              Thank you for using Spendora. Keep tracking
              your finances for better financial health!
            </Text>
          </Container>
        </Body>
      </Html>
    );
  }

  // BUDGET ALERT

  if (type === "budget-alert") {
    const remaining = budgetAmount - totalExpenses;

    const safePercentage = Math.max(0, percentageUsed);
    const progressWidth = Math.min(safePercentage, 100);

    const progressColor =
      safePercentage >= 90
        ? "#ef4444"
        : safePercentage >= 75
          ? "#f59e0b"
          : "#10b981";

    return (
      <Html>
        <Head />
        <Preview>
          Your Spendora monthly budget update
        </Preview>

        <Body style={styles.body}>
          <Container style={styles.container}>
            <Heading style={styles.title}>
              Budget Alert
            </Heading>

            <Text style={styles.text}>
              Hello {greeting},
            </Text>

            <Text style={styles.subtitle}>
              You’ve used {safePercentage.toFixed(1)}%
              {" "}of your monthly budget.
            </Text>

            {/* PROGRESS BAR */}

            <Section style={styles.progressWrapper}>
              <div style={styles.progressBackground}>
                <div
                  style={{
                    ...styles.progressFill,
                    width: `${progressWidth}%`,
                    backgroundColor: progressColor,
                  }}
                />
              </div>

              <Text style={styles.progressLabel}>
                {safePercentage.toFixed(1)}% used
              </Text>
            </Section>

            {/* BUDGET SUMMARY */}

            <Section style={styles.statsContainer}>
              <div style={styles.card}>
                <Text style={styles.cardLabel}>
                  Budget Amount
                </Text>

                <Text style={styles.cardValue}>
                  {formatMoney(budgetAmount, currency)}
                </Text>
              </div>

              <div style={styles.card}>
                <Text style={styles.cardLabel}>
                  Spent So Far
                </Text>

                <Text style={styles.expenseValue}>
                  {formatMoney(totalExpenses, currency)}
                </Text>
              </div>

              <div style={styles.card}>
                <Text style={styles.cardLabel}>
                  Remaining
                </Text>

                <Text
                  style={
                    remaining >= 0
                      ? styles.incomeValue
                      : styles.expenseValue
                  }
                >
                  {formatMoney(remaining, currency)}
                </Text>
              </div>
            </Section>

            {remaining < 0 && (
              <Text style={styles.warning}>
                You have exceeded your monthly budget by{" "}
                {formatMoney(Math.abs(remaining), currency)}.
                Consider reviewing your recent expenses.
              </Text>
            )}

            <Text style={styles.footer}>
              Stay on top of your spending with Spendora.
            </Text>
          </Container>
        </Body>
      </Html>
    );
  }

  // FALLBACK

  return (
    <Html>
      <Head />
      <Preview>Spendora notification</Preview>

      <Body style={styles.body}>
        <Container style={styles.container}>
          <Heading style={styles.title}>
            Spendora
          </Heading>

          <Text style={styles.text}>
            We couldn’t generate this email because the
            requested email template type is not supported.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

// EMAIL STYLES

const styles = {
  body: {
    backgroundColor: "#f3f4f6",
    fontFamily:
      "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    padding: "40px 0",
  },

  container: {
    backgroundColor: "#ffffff",
    margin: "0 auto",
    padding: "30px",
    borderRadius: "8px",
    maxWidth: "520px",
  },

  title: {
    fontSize: "28px",
    fontWeight: "700",
    textAlign: "center",
    marginBottom: "20px",
    color: "#111827",
  },

  heading: {
    fontSize: "20px",
    fontWeight: "600",
    marginBottom: "10px",
    color: "#111827",
  },

  text: {
    fontSize: "15px",
    lineHeight: "24px",
    color: "#374151",
    marginBottom: "10px",
  },

  subtitle: {
    fontSize: "16px",
    lineHeight: "24px",
    color: "#6b7280",
    marginBottom: "25px",
  },

  section: {
    marginTop: "25px",
  },

  statsContainer: {
    marginTop: "20px",
  },

  card: {
    backgroundColor: "#ffffff",
    borderRadius: "6px",
    padding: "18px",
    marginBottom: "15px",
    border: "1px solid #e5e7eb",
  },

  cardLabel: {
    fontSize: "14px",
    color: "#6b7280",
    marginBottom: "6px",
  },

  cardValue: {
    fontSize: "22px",
    fontWeight: "600",
    color: "#111827",
  },

  incomeValue: {
    fontSize: "22px",
    fontWeight: "600",
    color: "#059669",
  },

  expenseValue: {
    fontSize: "22px",
    fontWeight: "600",
    color: "#dc2626",
  },

  amountText: {
    fontSize: "15px",
    fontWeight: "600",
    color: "#111827",
  },

  row: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "8px 0",
    borderBottom: "1px solid #f3f4f6",
  },

  insight: {
    fontSize: "14px",
    lineHeight: "22px",
    color: "#374151",
    marginBottom: "10px",
  },

  footer: {
    marginTop: "30px",
    fontSize: "13px",
    lineHeight: "21px",
    color: "#6b7280",
    textAlign: "center",
  },

  progressWrapper: {
    marginBottom: "25px",
  },

  progressBackground: {
    width: "100%",
    height: "10px",
    backgroundColor: "#e5e7eb",
    borderRadius: "999px",
    overflow: "hidden",
  },

  progressFill: {
    height: "10px",
    borderRadius: "999px",
  },

  progressLabel: {
    fontSize: "13px",
    color: "#6b7280",
    marginTop: "8px",
  },

  warning: {
    marginTop: "20px",
    padding: "14px",
    backgroundColor: "#fef2f2",
    borderRadius: "6px",
    color: "#b91c1c",
    fontSize: "14px",
    lineHeight: "22px",
  },
};
