
"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Trash,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Clock,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { BarLoader } from "react-spinners";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { categoryColors } from "@/data/categories";
import { bulkDeleteTransactions } from "@/actions/account";

const ITEMS_PER_PAGE = 10;

const RECURRING_INTERVALS = {
  DAILY: "Daily",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  YEARLY: "Yearly",
};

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

function formatDate(value, dateFormat = "PP") {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return format(date, dateFormat);
}

export function TransactionTable({
  transactions = [],
  currentUserId,
  isOwner = false,
  currency = "USD",
}) {
  const router = useRouter();

  const [selectedIds, setSelectedIds] = useState([]);
  const [sortConfig, setSortConfig] = useState({
    field: "date",
    direction: "desc",
  });
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [recurringFilter, setRecurringFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Check whether the current user can manage a transaction.
  // This is a UI restriction. The server action must enforce
  // the same permissions independently.
  const canManageTransaction = (transaction) => {
    return (
      isOwner ||
      (Boolean(currentUserId) &&
        transaction.userId === currentUserId)
    );
  };

  // Build a set of transactions the current user can manage.
  const manageableTransactionIds = useMemo(() => {
    return new Set(
      transactions
        .filter(
          (transaction) =>
            isOwner ||
            (Boolean(currentUserId) &&
              transaction.userId === currentUserId)
        )
        .map((transaction) => transaction.id)
    );
  }, [transactions, currentUserId, isOwner]);

  // Exclude stale or no-longer-manageable selections.
  const validSelectedIds = useMemo(() => {
    return selectedIds.filter((id) =>
      manageableTransactionIds.has(id)
    );
  }, [selectedIds, manageableTransactionIds]);

  // Filter and sort transactions.
  const filteredAndSortedTransactions = useMemo(() => {
    let result = [...transactions];

    if (searchTerm.trim()) {
      const searchLower = searchTerm.toLowerCase();

      result = result.filter((transaction) =>
        transaction.description
          ?.toLowerCase()
          .includes(searchLower)
      );
    }

    if (typeFilter) {
      result = result.filter(
        (transaction) => transaction.type === typeFilter
      );
    }

    if (recurringFilter) {
      result = result.filter((transaction) => {
        return recurringFilter === "recurring"
          ? transaction.isRecurring
          : !transaction.isRecurring;
      });
    }

    result.sort((a, b) => {
      let comparison = 0;

      switch (sortConfig.field) {
        case "date": {
          const dateA = new Date(a.date).getTime();
          const dateB = new Date(b.date).getTime();

          comparison =
            (Number.isFinite(dateA) ? dateA : 0) -
            (Number.isFinite(dateB) ? dateB : 0);

          break;
        }

        case "amount": {
          comparison =
            (Number(a.amount) || 0) -
            (Number(b.amount) || 0);

          break;
        }

        case "category": {
          comparison = String(a.category || "").localeCompare(
            String(b.category || "")
          );

          break;
        }

        default:
          comparison = 0;
      }

      return sortConfig.direction === "asc"
        ? comparison
        : -comparison;
    });

    return result;
  }, [
    transactions,
    searchTerm,
    typeFilter,
    recurringFilter,
    sortConfig,
  ]);

  // Pagination calculations.
  const totalPages = Math.ceil(
    filteredAndSortedTransactions.length / ITEMS_PER_PAGE
  );

  // Keep the displayed page valid when transactions change.
  const safeCurrentPage = Math.min(
    currentPage,
    Math.max(totalPages, 1)
  );

  const paginatedTransactions = useMemo(() => {
    const startIndex =
      (safeCurrentPage - 1) * ITEMS_PER_PAGE;

    return filteredAndSortedTransactions.slice(
      startIndex,
      startIndex + ITEMS_PER_PAGE
    );
  }, [filteredAndSortedTransactions, safeCurrentPage]);

  const selectableTransactionIds = paginatedTransactions
    .filter(canManageTransaction)
    .map((transaction) => transaction.id);

  const handleSort = (field) => {
    setSortConfig((current) => ({
      field,
      direction:
        current.field === field &&
        current.direction === "asc"
          ? "desc"
          : "asc",
    }));
  };

  const handleSelect = (id) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  };

  const handleSelectAll = () => {
    if (selectableTransactionIds.length === 0) {
      return;
    }

    const allSelectableAreSelected =
      selectableTransactionIds.every((id) =>
        selectedIds.includes(id)
      );

    setSelectedIds((current) =>
      allSelectableAreSelected
        ? current.filter(
            (id) => !selectableTransactionIds.includes(id)
          )
        : [
            ...new Set([
              ...current,
              ...selectableTransactionIds,
            ]),
          ]
    );
  };

  // Delete transactions directly through the server action.
  // Selection is cleared only after a successful response.
  const handleDeleteTransactions = async (ids) => {
    const idsToDelete = [...new Set(ids)].filter((id) =>
      manageableTransactionIds.has(id)
    );

    if (idsToDelete.length === 0 || deleteLoading) {
      return;
    }

    const confirmationMessage =
      idsToDelete.length === 1
        ? "Are you sure you want to delete this transaction?"
        : `Are you sure you want to delete ${idsToDelete.length} transactions?`;

    if (!window.confirm(confirmationMessage)) {
      return;
    }

    setDeleteLoading(true);

    try {
      const result = await bulkDeleteTransactions(idsToDelete);

      if (result?.success) {
        toast.success(
          idsToDelete.length === 1
            ? "Transaction deleted successfully"
            : "Transactions deleted successfully"
        );

        setSelectedIds((current) =>
          current.filter((id) => !idsToDelete.includes(id))
        );

        router.refresh();
      } else {
        const errorMessage =
          typeof result?.error === "string"
            ? result.error
            : result?.error?.message ||
              "Could not delete transactions.";

        toast.error(errorMessage);
      }
    } catch (error) {
      console.error("Transaction deletion failed:", error);

      toast.error(
        error instanceof Error
          ? error.message
          : "Could not delete transactions."
      );
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleBulkDelete = () => {
    handleDeleteTransactions(validSelectedIds);
  };

  const handleClearFilters = () => {
    setSearchTerm("");
    setTypeFilter("");
    setRecurringFilter("");
    setCurrentPage(1);
    setSelectedIds([]);
  };

  const handlePageChange = (newPage) => {
    const nextPage = Math.min(
      Math.max(newPage, 1),
      Math.max(totalPages, 1)
    );

    setCurrentPage(nextPage);
    setSelectedIds([]);
  };

  const allSelectableAreSelected =
    selectableTransactionIds.length > 0 &&
    selectableTransactionIds.every((id) =>
      selectedIds.includes(id)
    );

  return (
    <div className="space-y-4">
      {deleteLoading && (
        <BarLoader
          className="mt-4"
          width="100%"
          color="#9333ea"
        />
      )}

      {/* Filters */}
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />

          <Input
            placeholder="Search transactions..."
            value={searchTerm}
            onChange={(event) => {
              setSearchTerm(event.target.value);
              setCurrentPage(1);
              setSelectedIds([]);
            }}
            className="pl-8"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Select
            value={typeFilter}
            onValueChange={(value) => {
              setTypeFilter(value);
              setCurrentPage(1);
              setSelectedIds([]);
            }}
          >
            <SelectTrigger className="w-32.5">
              <SelectValue placeholder="All Types" />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="INCOME">
                Income
              </SelectItem>

              <SelectItem value="EXPENSE">
                Expense
              </SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={recurringFilter}
            onValueChange={(value) => {
              setRecurringFilter(value);
              setCurrentPage(1);
              setSelectedIds([]);
            }}
          >
            <SelectTrigger className="w-32.5">
              <SelectValue placeholder="All Transactions" />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="recurring">
                Recurring Only
              </SelectItem>

              <SelectItem value="non-recurring">
                Non-recurring Only
              </SelectItem>
            </SelectContent>
          </Select>

          {/* Bulk Actions */}
          {validSelectedIds.length > 0 && (
            <Button
              variant="destructive"
              size="sm"
              onClick={handleBulkDelete}
              disabled={deleteLoading}
            >
              <Trash className="mr-2 h-4 w-4" />
              Delete Selected ({validSelectedIds.length})
            </Button>
          )}

          {(searchTerm || typeFilter || recurringFilter) && (
            <Button
              variant="outline"
              size="icon"
              onClick={handleClearFilters}
              title="Clear filters"
            >
              <X className="h-4 w-5" />
            </Button>
          )}
        </div>
      </div>

      {/* Transactions Table */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12.5">
                <Checkbox
                  checked={allSelectableAreSelected}
                  disabled={
                    selectableTransactionIds.length === 0 ||
                    deleteLoading
                  }
                  onCheckedChange={handleSelectAll}
                  aria-label="Select all manageable transactions"
                />
              </TableHead>

              <TableHead
                className="cursor-pointer"
                onClick={() => handleSort("date")}
              >
                <div className="flex items-center">
                  Date

                  {sortConfig.field === "date" &&
                    (sortConfig.direction === "asc" ? (
                      <ChevronUp className="ml-1 h-4 w-4" />
                    ) : (
                      <ChevronDown className="ml-1 h-4 w-4" />
                    ))}
                </div>
              </TableHead>

              <TableHead>Description</TableHead>

              <TableHead
                className="cursor-pointer"
                onClick={() => handleSort("category")}
              >
                <div className="flex items-center">
                  Category

                  {sortConfig.field === "category" &&
                    (sortConfig.direction === "asc" ? (
                      <ChevronUp className="ml-1 h-4 w-4" />
                    ) : (
                      <ChevronDown className="ml-1 h-4 w-4" />
                    ))}
                </div>
              </TableHead>

              <TableHead
                className="cursor-pointer text-right"
                onClick={() => handleSort("amount")}
              >
                <div className="flex items-center justify-end">
                  Amount

                  {sortConfig.field === "amount" &&
                    (sortConfig.direction === "asc" ? (
                      <ChevronUp className="ml-1 h-4 w-4" />
                    ) : (
                      <ChevronDown className="ml-1 h-4 w-4" />
                    ))}
                </div>
              </TableHead>

              <TableHead>Recurring</TableHead>
              <TableHead className="w-12.5" />
            </TableRow>
          </TableHeader>

          <TableBody>
            {paginatedTransactions.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="text-center text-muted-foreground"
                >
                  No transactions found
                </TableCell>
              </TableRow>
            ) : (
              paginatedTransactions.map((transaction) => {
                const category =
                  transaction.category || "Uncategorized";

                const recurringLabel =
                  RECURRING_INTERVALS[
                    transaction.recurringInterval
                  ] || "Recurring";

                const canManage =
                  canManageTransaction(transaction);

                return (
                  <TableRow key={transaction.id}>
                    <TableCell>
                      <Checkbox
                        checked={selectedIds.includes(
                          transaction.id
                        )}
                        disabled={!canManage || deleteLoading}
                        onCheckedChange={() =>
                          handleSelect(transaction.id)
                        }
                        aria-label={`Select transaction ${transaction.description || transaction.id}`}
                      />
                    </TableCell>

                    <TableCell>
                      {formatDate(transaction.date, "PP")}
                    </TableCell>

                    <TableCell>
                      {transaction.description || "—"}
                    </TableCell>

                    <TableCell className="capitalize">
                      <span
                        style={{
                          background:
                            categoryColors[category] ||
                            "transparent",
                        }}
                        className="rounded px-2 py-1 text-sm text-white"
                      >
                        {category}
                      </span>
                    </TableCell>

                    <TableCell
                      className={cn(
                        "text-right font-medium",
                        transaction.type === "EXPENSE"
                          ? "text-red-500"
                          : "text-green-500"
                      )}
                    >
                      {transaction.type === "EXPENSE"
                        ? "-"
                        : "+"}

                      {formatCurrency(
                        transaction.amount,
                        currency
                      )}
                    </TableCell>

                    <TableCell>
                      {transaction.isRecurring ? (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Badge
                                variant="secondary"
                                className="gap-1 bg-purple-100 text-purple-700 hover:bg-purple-200"
                              >
                                <RefreshCw className="h-3 w-3" />
                                {recurringLabel}
                              </Badge>
                            </TooltipTrigger>

                            <TooltipContent>
                              <div className="text-sm">
                                <div className="font-medium">
                                  Next Date:
                                </div>

                                <div>
                                  {formatDate(
                                    transaction.nextRecurringDate,
                                    "PPP"
                                  )}
                                </div>
                              </div>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      ) : (
                        <Badge
                          variant="outline"
                          className="gap-1"
                        >
                          <Clock className="h-3 w-3" />
                          One-time
                        </Badge>
                      )}
                    </TableCell>

                    <TableCell>
                      {canManage ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              className="h-8 w-8 p-0"
                              aria-label="Transaction actions"
                              disabled={deleteLoading}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>

                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              disabled={deleteLoading}
                              onClick={() =>
                                router.push(
                                  `/transaction/create?edit=${transaction.id}`
                                )
                              }
                            >
                              Edit
                            </DropdownMenuItem>

                            <DropdownMenuSeparator />

                            <DropdownMenuItem
                              className="text-destructive"
                              disabled={deleteLoading}
                              onClick={() =>
                                handleDeleteTransactions([
                                  transaction.id,
                                ])
                              }
                            >
                              <Trash className="mr-2 h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          View only
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={() =>
              handlePageChange(safeCurrentPage - 1)
            }
            disabled={
              safeCurrentPage === 1 || deleteLoading
            }
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>

          <span className="text-sm">
            Page {safeCurrentPage} of {totalPages}
          </span>

          <Button
            variant="outline"
            size="icon"
            onClick={() =>
              handlePageChange(safeCurrentPage + 1)
            }
            disabled={
              safeCurrentPage === totalPages ||
              deleteLoading
            }
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
