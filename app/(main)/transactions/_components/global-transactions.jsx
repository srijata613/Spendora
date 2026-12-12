"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { getGlobalTransactions } from "@/actions/global-transactions";
import { bulkDeleteTransactions } from "@/actions/account";
import { defaultCategories } from "@/data/categories";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

const PAGE_SIZE = 20;

function formatCurrency(amount, currency = "USD") {
  const value = Number(amount);

  if (!Number.isFinite(value)) {
    return "—";
  }

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

function formatCategory(category) {
  return String(category || "Uncategorized")
    .split("-")
    .map(
      (part) =>
        part.charAt(0).toUpperCase() + part.slice(1)
    )
    .join(" ");
}

function toQuery(filters, page, sort) {
  return {
    page,

    pageSize: PAGE_SIZE,

    search: filters.search.trim(),

    accountId: filters.accountId || undefined,

    type: filters.type || undefined,

    status: filters.status || undefined,

    category: filters.category || undefined,

    startDate: filters.startDate || undefined,

    endDate: filters.endDate || undefined,

    minAmount:
      filters.minAmount === ""
        ? undefined
        : Number(filters.minAmount),

    maxAmount:
      filters.maxAmount === ""
        ? undefined
        : Number(filters.maxAmount),

    sortBy: sort.field,

    sortDirection: sort.direction,
  };
}

const initialFilters = {
  search: "",
  accountId: "",
  type: "",
  status: "",
  category: "",
  startDate: "",
  endDate: "",
  minAmount: "",
  maxAmount: "",
};

export function GlobalTransactions({
  initialResult,
  accounts,
}) {
  const [result, setResult] = useState(initialResult);

  const [filters, setFilters] = useState(initialFilters);

  const [sort, setSort] = useState({
    field: "date",
    direction: "desc",
  });

  const [loading, setLoading] = useState(false);

  const [selectedIds, setSelectedIds] = useState([]);

  const [deleting, setDeleting] = useState(false);

  const transactions = result?.data || [];

  const pagination = result?.pagination || {
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 1,
  };

  const summary = result?.summary || {
    completed: 0,
    pending: 0,
    failed: 0,
  };

  async function loadTransactions(
    page = 1,
    nextFilters = filters,
    nextSort = sort
  ) {
    setLoading(true);
    setSelectedIds([]);

    try {
      const response = await getGlobalTransactions(
        toQuery(nextFilters, page, nextSort)
      );

      setResult(response);
    } catch (error) {
      toast.error(
        error?.message || "Could not load transactions."
      );
    } finally {
      setLoading(false);
    }
  }

  function updateFilter(name, value) {
    setFilters((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function clearFilters() {
    setFilters(initialFilters);
    setSelectedIds([]);

    loadTransactions(1, initialFilters, sort);
  }

  function toggleSort(field) {
    const nextSort = {
      field,

      direction:
        sort.field === field && sort.direction === "asc"
          ? "desc"
          : "asc",
    };

    setSort(nextSort);

    loadTransactions(1, filters, nextSort);
  }

  function toggleSelected(id) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter(
            (selectedId) => selectedId !== id
          )
        : [...current, id]
    );
  }

  function toggleAllVisible() {
    const deletableIds = transactions
      .filter((transaction) => transaction.canEdit)
      .map((transaction) => transaction.id);

    const allSelected =
      deletableIds.length > 0 &&
      deletableIds.every((id) =>
        selectedIds.includes(id)
      );

    setSelectedIds((current) =>
      allSelected
        ? current.filter(
            (id) => !deletableIds.includes(id)
          )
        : [...new Set([...current, ...deletableIds])]
    );
  }

  async function deleteSelected() {
    if (!selectedIds.length) {
      return;
    }

    const confirmed = window.confirm(
      `Delete ${selectedIds.length} selected transaction${
        selectedIds.length === 1 ? "" : "s"
      }? This will also reverse their completed balance effects.`
    );

    if (!confirmed) {
      return;
    }

    setDeleting(true);

    try {
      const response = await bulkDeleteTransactions(
        selectedIds
      );

      if (!response?.success) {
        throw new Error(
          response?.error ||
            "Could not delete selected transactions."
        );
      }

      toast.success("Selected transactions deleted.");

      await loadTransactions(pagination.page);
    } catch (error) {
      toast.error(
        error?.message ||
          "Could not delete selected transactions."
      );
    } finally {
      setDeleting(false);
    }
  }

  const hasFilters = Object.values(filters).some(
    (value) => value !== ""
  );

  const firstItem =
    pagination.total === 0
      ? 0
      : (pagination.page - 1) * pagination.pageSize + 1;

  const lastItem = Math.min(
    pagination.page * pagination.pageSize,
    pagination.total
  );

  const deletableTransactions = transactions.filter(
    (transaction) => transaction.canEdit
  );

  const allDeletableSelected =
    deletableTransactions.length > 0 &&
    deletableTransactions.every((transaction) =>
      selectedIds.includes(transaction.id)
    );

  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <p className="text-sm text-muted-foreground">
            Matching transactions
          </p>

          <p className="mt-2 text-2xl font-semibold tracking-tight">
            {pagination.total.toLocaleString()}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <p className="text-sm text-muted-foreground">
            Completed
          </p>

          <p className="mt-2 text-2xl font-semibold tracking-tight text-emerald-600">
            {summary.completed.toLocaleString()}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <p className="text-sm text-muted-foreground">
            Pending / failed
          </p>

          <p className="mt-2 text-2xl font-semibold tracking-tight">
            {(summary.pending + summary.failed).toLocaleString()}
          </p>
        </div>
      </div>

      {/* Filters */}
      <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />

          <h2 className="font-semibold">
            Find transactions
          </h2>
        </div>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            loadTransactions(1);
          }}
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />

            <Input
              value={filters.search}
              onChange={(event) =>
                updateFilter("search", event.target.value)
              }
              placeholder="Search description, category, or account..."
              className="h-10 pl-9"
              maxLength={120}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1.5 text-xs font-medium text-muted-foreground">
              Account

              <select
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                value={filters.accountId}
                onChange={(event) =>
                  updateFilter("accountId", event.target.value)
                }
              >
                <option value="">All accounts</option>

                {accounts.map((account) => (
                  <option
                    key={account.id}
                    value={account.id}
                  >
                    {account.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium text-muted-foreground">
              Type

              <select
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                value={filters.type}
                onChange={(event) =>
                  updateFilter("type", event.target.value)
                }
              >
                <option value="">All types</option>
                <option value="INCOME">Income</option>
                <option value="EXPENSE">Expense</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium text-muted-foreground">
              Status

              <select
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                value={filters.status}
                onChange={(event) =>
                  updateFilter("status", event.target.value)
                }
              >
                <option value="">All statuses</option>
                <option value="COMPLETED">Completed</option>
                <option value="PENDING">Pending</option>
                <option value="FAILED">Failed</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium text-muted-foreground">
              Category

              <select
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                value={filters.category}
                onChange={(event) =>
                  updateFilter("category", event.target.value)
                }
              >
                <option value="">All categories</option>

                {defaultCategories.map((category) => (
                  <option
                    key={category.id}
                    value={category.id}
                  >
                    {category.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium text-muted-foreground">
              From

              <Input
                type="date"
                value={filters.startDate}
                onChange={(event) =>
                  updateFilter("startDate", event.target.value)
                }
                className="h-10"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-muted-foreground">
              To

              <Input
                type="date"
                value={filters.endDate}
                onChange={(event) =>
                  updateFilter("endDate", event.target.value)
                }
                className="h-10"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-muted-foreground">
              Minimum amount (account currency)

              <Input
                type="number"
                min="0"
                step="0.01"
                value={filters.minAmount}
                onChange={(event) =>
                  updateFilter("minAmount", event.target.value)
                }
                placeholder="No minimum"
                className="h-10"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-muted-foreground">
              Maximum amount (account currency)

              <Input
                type="number"
                min="0"
                step="0.01"
                value={filters.maxAmount}
                onChange={(event) =>
                  updateFilter("maxAmount", event.target.value)
                }
                placeholder="No maximum"
                className="h-10"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              disabled={loading}
              className="min-w-28 gap-2 rounded-xl"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}

              Apply filters
            </Button>

            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                onClick={clearFilters}
                disabled={loading}
                className="gap-2 rounded-xl"
              >
                <X className="h-4 w-4" />
                Clear filters
              </Button>
            )}

            <span className="text-xs text-muted-foreground">
              Filters are applied together when you select Apply.
            </span>
          </div>
        </form>
      </section>

      {/* Transaction table */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:px-5">
          <div>
            <h2 className="font-semibold">
              All transactions
            </h2>

            <p className="mt-1 text-xs text-muted-foreground">
              Showing {firstItem.toLocaleString()}–
              {lastItem.toLocaleString()} of{" "}
              {pagination.total.toLocaleString()}
            </p>
          </div>

          {selectedIds.length > 0 && (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={deleteSelected}
              disabled={deleting}
              className="gap-2 rounded-lg"
            >
              {deleting && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}

              Delete selected ({selectedIds.length})
            </Button>
          )}
        </div>

        {loading && (
          <div className="h-1 w-full animate-pulse bg-primary/30" />
        )}

        {transactions.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-16 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <Search className="h-5 w-5" />
            </div>

            <h3 className="font-semibold">
              No transactions found
            </h3>

            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Try changing your filters, or add a transaction
              to start building your financial history.
            </p>

            <Button
              asChild
              className="mt-4 rounded-xl"
            >
              <Link href="/transaction/create">
                Add transaction
              </Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-212.5 text-sm">
                <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label="Select all transactions on this page that you can delete"
                        checked={allDeletableSelected}
                        disabled={deletableTransactions.length === 0}
                        onChange={toggleAllVisible}
                      />
                    </th>

                    <th className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          toggleSort("description")
                        }
                        className="hover:text-foreground"
                      >
                        Description{" "}
                        {sort.field === "description"
                          ? sort.direction === "asc"
                            ? "↑"
                            : "↓"
                          : ""}
                      </button>
                    </th>

                    <th className="px-3 py-3">
                      Account
                    </th>

                    <th className="px-3 py-3">
                      Category
                    </th>

                    <th className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort("date")}
                        className="hover:text-foreground"
                      >
                        Date{" "}
                        {sort.field === "date"
                          ? sort.direction === "asc"
                            ? "↑"
                            : "↓"
                          : ""}
                      </button>
                    </th>

                    <th className="px-3 py-3">
                      Status
                    </th>

                    <th className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort("amount")}
                        className="hover:text-foreground"
                      >
                        Amount{" "}
                        {sort.field === "amount"
                          ? sort.direction === "asc"
                            ? "↑"
                            : "↓"
                          : ""}
                      </button>
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-border">
                  {transactions.map((transaction) => {
                    const isIncome =
                      transaction.type === "INCOME";

                    return (
                      <tr
                        key={transaction.id}
                        className="transition-colors hover:bg-muted/30"
                      >
                        <td className="px-4 py-4">
                          <input
                            type="checkbox"
                            aria-label={`Select ${
                              transaction.description ||
                              "transaction"
                            }`}
                            disabled={!transaction.canEdit}
                            checked={selectedIds.includes(
                              transaction.id
                            )}
                            onChange={() =>
                              toggleSelected(transaction.id)
                            }
                          />
                        </td>

                        <td className="px-3 py-4">
                          <div className="flex items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                isIncome
                                  ? "bg-emerald-500/10 text-emerald-600"
                                  : "bg-rose-500/10 text-rose-600"
                              }`}
                            >
                              {isIncome ? (
                                <ArrowDownLeft className="h-4 w-4" />
                              ) : (
                                <ArrowUpRight className="h-4 w-4" />
                              )}
                            </span>

                            <div className="min-w-0">
                              {transaction.canEdit ? (
                                <Link
                                  href={`/transaction/create?edit=${transaction.id}`}
                                  className="block max-w-64 truncate font-medium hover:text-primary hover:underline"
                                >
                                  {transaction.description ||
                                    "Untitled transaction"}
                                </Link>
                              ) : (
                                <p className="max-w-64 truncate font-medium">
                                  {transaction.description ||
                                    "Untitled transaction"}
                                </p>
                              )}

                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {isIncome ? "Income" : "Expense"}
                                {transaction.isRecurring
                                  ? " · Recurring"
                                  : ""}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-4">
                          <div className="font-medium">
                            {transaction.account?.name ||
                              "Unknown account"}
                          </div>

                          <div className="text-xs text-muted-foreground">
                            {transaction.account?.currency ||
                              "USD"}
                          </div>
                        </td>

                        <td className="px-3 py-4">
                          <Badge
                            variant="outline"
                            className="font-normal"
                          >
                            {formatCategory(transaction.category)}
                          </Badge>
                        </td>

                        <td className="whitespace-nowrap px-3 py-4 text-muted-foreground">
                          {format(
                            new Date(transaction.date),
                            "MMM d, yyyy"
                          )}
                        </td>

                        <td className="px-3 py-4">
                          <Badge
                            variant={
                              transaction.status === "COMPLETED"
                                ? "secondary"
                                : transaction.status === "FAILED"
                                  ? "destructive"
                                  : "outline"
                            }
                          >
                            {transaction.status.toLowerCase()}
                          </Badge>
                        </td>

                        <td
                          className={`whitespace-nowrap px-4 py-4 text-right font-semibold tabular-nums ${
                            isIncome
                              ? "text-emerald-600"
                              : "text-foreground"
                          }`}
                        >
                          {isIncome ? "+" : "−"}
                          {formatCurrency(
                            transaction.amount,
                            transaction.account?.currency || "USD"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col justify-between gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:px-5">
              <p className="text-xs text-muted-foreground">
                Page {pagination.page} of{" "}
                {pagination.totalPages}
              </p>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    loading || pagination.page <= 1
                  }
                  onClick={() =>
                    loadTransactions(pagination.page - 1)
                  }
                  className="gap-1 rounded-lg"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    loading ||
                    pagination.page >= pagination.totalPages
                  }
                  onClick={() =>
                    loadTransactions(pagination.page + 1)
                  }
                  className="gap-1 rounded-lg"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}