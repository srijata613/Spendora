import Link from "next/link";
import { ArrowLeftRight, Plus } from "lucide-react";

import { getGlobalTransactions } from "@/actions/global-transactions";
import { getUserAccounts } from "@/actions/dashboard";
import { Button } from "@/components/ui/button";
import { GlobalTransactions } from "./_components/global-transactions";

export const metadata = {
  title: "Transactions | Spendora",
  description:
    "Search, filter, and manage your financial transactions.",
};

export default async function TransactionsPage() {
  const [initialResult, accounts] = await Promise.all([
    getGlobalTransactions({
      page: 1,
      pageSize: 20,
    }),

    getUserAccounts(),
  ]);

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
            <ArrowLeftRight className="h-4 w-4" />
            Financial activity
          </div>

          <h1 className="gradient-title text-4xl font-bold tracking-tight sm:text-5xl">
            Transactions
          </h1>

          <p className="mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Your income and expenses across the accounts you own
            and accounts shared with you.
          </p>
        </div>

        <Button asChild className="gap-2 rounded-xl">
          <Link href="/transaction/create">
            <Plus className="h-4 w-4" />
            Add transaction
          </Link>
        </Button>
      </div>

      <GlobalTransactions
        initialResult={initialResult}
        accounts={accounts.map((account) => ({
          id: account.id,
          name: account.name,
          currency: account.currency || "USD",
        }))}
      />
    </div>
  );
}