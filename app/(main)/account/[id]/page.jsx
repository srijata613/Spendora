
import { Suspense } from "react";
import { getAccountWithTransactions } from "@/actions/account";
import { BarLoader } from "react-spinners";
import { TransactionTable } from "../_components/transaction-table";
import { notFound } from "next/navigation";
import { AccountChart } from "../_components/account-chart";
import InviteMemberDrawer from "@/components/invite-member-drawer";

function formatCurrency(amount, currency = "USD") {
  const numericAmount = Number(amount);

  if (!Number.isFinite(numericAmount)) {
    return "—";
  }

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(numericAmount);
  } catch {
    return `${currency} ${numericAmount.toFixed(2)}`;
  }
}

export default async function AccountPage({ params }) {
  const { id } = await params;

  const accountData = await getAccountWithTransactions(id);

  if (!accountData) {
    notFound();
  }

  const { transactions, ...account } = accountData;
  const currency = account.currency || "USD";

  return (
    <div className="space-y-8 px-5">
      {/* Header */}
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="gradient-title text-4xl font-bold tracking-tight capitalize sm:text-5xl">
            {account.name}
          </h1>

          <p className="text-muted-foreground">
            {account.type.charAt(0) +
              account.type.slice(1).toLowerCase()}{" "}
            Account
          </p>
        </div>

        <div className="pb-2 text-right">
          <div className="text-xl font-bold sm:text-2xl">
            {formatCurrency(account.balance, currency)}
          </div>

          <p className="text-sm text-muted-foreground">
            {account._count.transactions} Transactions
          </p>
        </div>
      </div>

      {/* Account Members */}
      {account.members?.length > 0 && (
        <section className="space-y-3 rounded-xl border p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Members</h2>
            <InviteMemberDrawer accountId={account.id} />
          </div>

          {account.members.map((member) => (
            <div
              key={member.id}
              className="flex justify-between gap-3 text-sm"
            >
              <span>{member.user.email}</span>

              <span className="text-muted-foreground">
                {member.role}
              </span>
            </div>
          ))}
        </section>
      )}

      {/* Chart Section */}
      <Suspense
        fallback={
          <BarLoader
            className="mt-4"
            width="100%"
            color="#9333ea"
          />
        }
      >
        <AccountChart
          transactions={transactions}
          currency={currency}
        />
      </Suspense>

      {/* Transactions Table */}
      <Suspense
        fallback={
          <BarLoader
            className="mt-4"
            width="100%"
            color="#9333ea"
          />
        }
      >
        <TransactionTable
          transactions={transactions}
          currency={currency}
        />
      </Suspense>
    </div>
  );
}
