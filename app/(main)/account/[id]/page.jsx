import { Suspense } from "react";
import { getAccountWithTransactions } from "@/actions/account";
import { BarLoader } from "react-spinners";
import { TransactionTable } from "../_components/transaction-table";
import { notFound } from "next/navigation";
import { AccountChart } from "../_components/account-chart";
import { AccountOwnerActions } from "@/components/account-owner-actions";
import { AccountSharingPanel } from "@/components/account-sharing-panel";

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
  const isOwner = account.isOwner;

  return (
    <div className="space-y-8 px-5">
      <div className="flex flex-col gap-5 border-b pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
              {isOwner ? "Owner" : "Shared with you"}
            </span>
            <span className="text-xs text-muted-foreground">
              {currency}
            </span>
          </div>

          <h1 className="gradient-title wrap-break-word text-4xl font-bold tracking-tight capitalize sm:text-5xl">
            {account.name}
          </h1>

          <p className="mt-1 text-muted-foreground">
            {account.type.charAt(0) +
              account.type.slice(1).toLowerCase()} Account
          </p>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 sm:justify-end">
          <div className="sm:text-right">
            <div className="text-xl font-bold sm:text-2xl">
              {formatCurrency(account.balance, currency)}
            </div>
            <p className="text-sm text-muted-foreground">
              {account._count.transactions} Transactions
            </p>
          </div>

          {isOwner && <AccountOwnerActions account={account} />}
        </div>
      </div>

      <AccountSharingPanel
        accountId={account.id}
        members={account.members || []}
        currentUserId={account.currentUserId}
        isOwner={isOwner}
      />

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
          currentUserId={account.currentUserId}
          isOwner={isOwner}
        />
      </Suspense>
    </div>
  );
}