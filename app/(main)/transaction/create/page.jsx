import { getTransactionAccounts } from "@/actions/transaction-accounts";
import { defaultCategories } from "@/data/categories";
import { AddTransactionForm } from "../_components/transaction-form";
import { getTransaction } from "@/actions/transaction";

export const metadata = {
  title: "Add Transaction | Spendora",
  description: "Record income and expenses across your accounts.",
};

export default async function AddTransactionPage({ searchParams }) {
  const params = await searchParams;
  const editId = params?.edit;

  const [accounts, initialData] = await Promise.all([
    getTransactionAccounts(),
    editId ? getTransaction(editId) : Promise.resolve(null),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Financial activity
          </p>

          <h1 className="gradient-title text-4xl font-extrabold tracking-tight sm:text-5xl">
            {editId ? "Edit transaction" : "Add transaction"}
          </h1>

          <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
            {editId
              ? "Update the details and keep your financial records accurate."
              : "Record money coming in or going out, and keep every account up to date."}
          </p>
        </div>

        <div className="hidden rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-muted-foreground shadow-sm sm:block">
          {accounts.length} {accounts.length === 1 ? "account" : "accounts"} available
        </div>
      </header>

      <AddTransactionForm
        accounts={accounts}
        categories={defaultCategories}
        editMode={Boolean(editId)}
        initialData={initialData}
      />
    </div>
  );
}