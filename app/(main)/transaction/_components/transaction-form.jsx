
"use client";

import { useCallback, useMemo, useState, useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format, isValid } from "date-fns";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  CircleAlert,
  CreditCard,
  Loader2,
  Plus,
  Repeat2,
  Wallet,
} from "lucide-react";
import useFetch from "@/hooks/use-fetch";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { CreateAccountDrawer } from "@/components/create-account-drawer";
import { cn } from "@/lib/utils";
import { createTransaction, updateTransaction } from "@/actions/transaction";
import { transactionSchema } from "@/app/lib/schema";
import { ReceiptScanner } from "./recipt-scanner";

function formatCurrency(amount, currency = "USD") {
  const numericAmount = Number(amount);

  if (!Number.isFinite(numericAmount)) return "—";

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

function FieldError({ children }) {
  if (!children) return null;

  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-destructive">
      <CircleAlert className="h-3.5 w-3.5 shrink-0" />
      {children}
    </p>
  );
}

export function AddTransactionForm({
  accounts: initialAccounts = [],
  categories = [],
  editMode = false,
  initialData = null,
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit");

  const [createdAccounts, setCreatedAccounts] = useState([]);

  const accounts = useMemo(() => {
    const merged = [...createdAccounts, ...initialAccounts];
    const unique = new Map();

    merged.forEach((account) => {
      if (account?.id) {
        unique.set(account.id, account);
      }
    });

    return Array.from(unique.values());
  }, [createdAccounts, initialAccounts]);

  const defaultAccountId = useMemo(() => {
    const preferred = initialAccounts.find((account) => account.isDefault);
    return preferred?.id || initialAccounts[0]?.id || "";
  }, [initialAccounts]);

  const defaultValues = useMemo(
    () =>
      editMode && initialData
        ? {
            type: initialData.type,
            amount: String(initialData.amount ?? ""),
            description: initialData.description || "",
            accountId: initialData.accountId || defaultAccountId,
            category: initialData.category || "",
            date: new Date(initialData.date),
            isRecurring: Boolean(initialData.isRecurring),
            recurringInterval: initialData.recurringInterval || undefined,
          }
        : {
            type: "EXPENSE",
            amount: "",
            description: "",
            accountId: defaultAccountId,
            category: "",
            date: new Date(),
            isRecurring: false,
            recurringInterval: undefined,
          },
    [editMode, initialData, defaultAccountId]
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
    control,
    setValue,
    reset,
  } = useForm({
    resolver: zodResolver(transactionSchema),
    defaultValues,
  });

  const {
    loading: transactionLoading,
    fn: transactionFn,
    data: transactionResult,
  } = useFetch(editMode ? updateTransaction : createTransaction);

  const type = useWatch({ control, name: "type" });
  const amount = useWatch({ control, name: "amount" });
  const categoryValue = useWatch({ control, name: "category" });
  const isRecurring = useWatch({ control, name: "isRecurring" });
  const date = useWatch({ control, name: "date" });
  const selectedAccountId = useWatch({ control, name: "accountId" });
  const description = useWatch({ control, name: "description" });
  const recurringInterval = useWatch({
    control,
    name: "recurringInterval",
  });

  const selectedAccount = accounts.find(
    (account) => account.id === selectedAccountId
  );

  const selectedCurrency = selectedAccount?.currency || "USD";

  const filteredCategories = categories.filter(
    (category) => category.type === type
  );

  const handleAccountCreated = useCallback(
    (createdAccount) => {
      if (!createdAccount?.id) return;

      setCreatedAccounts((current) => {
        const withoutDuplicate = current.filter(
          (account) => account.id !== createdAccount.id
        );

        return [createdAccount, ...withoutDuplicate];
      });

      setValue("accountId", createdAccount.id, {
        shouldValidate: true,
        shouldDirty: true,
      });
    },
    [setValue]
  );

  const handleTypeChange = (nextType) => {
    if (nextType === type) return;

    setValue("type", nextType, {
      shouldValidate: true,
      shouldDirty: true,
    });

    setValue("category", "", {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const handleScanComplete = useCallback(
    (scannedData) => {
      if (!scannedData) return;

      if (scannedData.amount !== undefined) {
        setValue("amount", String(scannedData.amount), {
          shouldValidate: true,
          shouldDirty: true,
        });
      }

      if (scannedData.date) {
        const scannedDate = new Date(scannedData.date);

        if (isValid(scannedDate)) {
          setValue("date", scannedDate, {
            shouldValidate: true,
            shouldDirty: true,
          });
        }
      }

      if (scannedData.description) {
        setValue("description", scannedData.description, {
          shouldValidate: true,
          shouldDirty: true,
        });
      }

      if (scannedData.category) {
        const matchingCategory = categories.find(
          (item) => item.id === scannedData.category && item.type === type
        );

        if (matchingCategory) {
          setValue("category", matchingCategory.id, {
            shouldValidate: true,
            shouldDirty: true,
          });
        }
      }

      toast.success("Receipt details added to the form");
    },
    [categories, setValue, type]
  );

  const onSubmit = async (data) => {
    if (transactionLoading) return;

    if (editMode && !editId) {
      toast.error("Transaction ID is missing. Please reopen the transaction.");
      return;
    }

    const formData = {
      ...data,
      amount: Number.parseFloat(data.amount),
    };

    if (!Number.isFinite(formData.amount) || formData.amount <= 0) {
      toast.error("Enter a valid transaction amount.");
      return;
    }

    try {
      if (editMode) {
        await transactionFn(editId, formData);
      } else {
        await transactionFn(formData);
      }
    } catch (error) {
      console.error("Transaction submission failed:", error);
      toast.error("Something went wrong. Please try again.");
    }
  };

  useEffect(() => {
    if (!transactionResult || transactionLoading) return;

    if (transactionResult.success) {
      toast.success(
        editMode
          ? "Transaction updated successfully"
          : "Transaction created successfully"
      );

      const accountId =
        transactionResult.data?.accountId ||
        selectedAccountId ||
        defaultAccountId;

      reset({
        type: "EXPENSE",
        amount: "",
        description: "",
        accountId: defaultAccountId,
        category: "",
        date: new Date(),
        isRecurring: false,
        recurringInterval: undefined,
      });

      if (accountId) {
        router.push(`/account/${accountId}`);
      } else {
        router.push("/dashboard");
      }

      router.refresh();
    } else if (transactionResult.error) {
      toast.error(transactionResult.error);
    }
  }, [
    transactionResult,
    transactionLoading,
    editMode,
    reset,
    router,
    selectedAccountId,
    defaultAccountId,
  ]);

  const formattedDate =
    date && isValid(date)
      ? format(date, "MMMM d, yyyy")
      : "Choose date";

  const formattedAmount = amount
    ? formatCurrency(amount, selectedCurrency)
    : formatCurrency(0, selectedCurrency);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
          <div className="border-b border-border bg-muted/25 px-5 py-4 sm:px-7">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold tracking-tight">
                  Transaction details
                </h2>

                <p className="mt-1 text-xs text-muted-foreground">
                  Enter the details below. Required fields are marked automatically.
                </p>
              </div>

              {!editMode && (
                <div className="w-full sm:w-48">
                  <ReceiptScanner onScanComplete={handleScanComplete} />
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6 p-5 sm:p-7">
            <div className="space-y-2">
              <label className="text-sm font-medium">
                Transaction type
              </label>

              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-muted p-1.5">
                <button
                  type="button"
                  onClick={() => handleTypeChange("EXPENSE")}
                  aria-pressed={type === "EXPENSE"}
                  className={cn(
                    "flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all",
                    type === "EXPENSE"
                      ? "bg-background text-foreground shadow-sm ring-1 ring-border"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <ArrowUpRight className="h-4 w-4 text-rose-500" />
                  Expense
                </button>

                <button
                  type="button"
                  onClick={() => handleTypeChange("INCOME")}
                  aria-pressed={type === "INCOME"}
                  className={cn(
                    "flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all",
                    type === "INCOME"
                      ? "bg-background text-foreground shadow-sm ring-1 ring-border"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <ArrowDownLeft className="h-4 w-4 text-emerald-500" />
                  Income
                </button>
              </div>

              <FieldError>{errors.type?.message}</FieldError>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Amount{" "}
                  <span className="text-muted-foreground">
                    ({selectedCurrency})
                  </span>
                </label>

                <div className="relative">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                    {selectedCurrency}
                  </span>

                  <Input
                    type="number"
                    min="0.01"
                    max="9999999999.99"
                    step="0.01"
                    inputMode="decimal"
                    placeholder="0.00"
                    className="h-12 rounded-xl pl-16 text-base font-semibold tabular-nums"
                    {...register("amount")}
                  />
                </div>

                <FieldError>{errors.amount?.message}</FieldError>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Account</label>

                {accounts.length > 0 ? (
                  <Select
                    onValueChange={(value) =>
                      setValue("accountId", value, {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    }
                    value={selectedAccountId || ""}
                  >
                    <SelectTrigger className="h-12 w-full rounded-xl">
                      <SelectValue placeholder="Choose an account" />
                    </SelectTrigger>

                    <SelectContent position="popper">
                      {accounts.map((account) => (
                        <SelectItem key={account.id} value={account.id}>
                          <span className="flex min-w-0 items-center gap-2">
                            <Wallet className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <span className="truncate">{account.name}</span>

                            {account.isShared && (
                              <span className="text-[10px] text-muted-foreground">
                                Shared
                              </span>
                            )}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="flex h-12 items-center rounded-xl border border-dashed border-amber-500/40 bg-amber-500/5 px-3 text-sm text-muted-foreground">
                    No accounts available yet
                  </div>
                )}

                <div className="flex items-center justify-between gap-3">
                  <FieldError>{errors.accountId?.message}</FieldError>

                  <CreateAccountDrawer onCreated={handleAccountCreated}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="ml-auto h-8 shrink-0 gap-1.5 rounded-lg px-2 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {accounts.length
                        ? "Add account"
                        : "Create your first account"}
                    </Button>
                  </CreateAccountDrawer>
                </div>
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">Category</label>

                <Select
                  onValueChange={(value) =>
                    setValue("category", value, {
                      shouldValidate: true,
                      shouldDirty: true,
                    })
                  }
                  value={categoryValue || ""}
                >
                  <SelectTrigger className="h-12 w-full rounded-xl">
                    <SelectValue placeholder="Choose a category" />
                  </SelectTrigger>

                  <SelectContent position="popper">
                    {filteredCategories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <FieldError>{errors.category?.message}</FieldError>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Date</label>

                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-12 w-full justify-start gap-2 rounded-xl px-3 font-normal"
                    >
                      <CalendarDays className="h-4 w-4 text-muted-foreground" />
                      <span className="truncate">{formattedDate}</span>
                    </Button>
                  </PopoverTrigger>

                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={date}
                      onSelect={(selectedDate) =>
                        setValue("date", selectedDate, {
                          shouldValidate: true,
                          shouldDirty: true,
                        })
                      }
                      disabled={(calendarDate) =>
                        calendarDate > new Date() ||
                        calendarDate < new Date("1900-01-01")
                      }
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>

                <FieldError>{errors.date?.message}</FieldError>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>

              <Input
                placeholder={
                  type === "INCOME"
                    ? "e.g. Monthly salary"
                    : "e.g. Groceries, electricity bill..."
                }
                className="h-12 rounded-xl"
                maxLength={500}
                {...register("description")}
              />

              <p className="text-xs text-muted-foreground">
                Add a short note to make this transaction easier to find later.
              </p>

              <FieldError>{errors.description?.message}</FieldError>
            </div>

            <div className="rounded-2xl border border-border bg-muted/25 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Repeat2 className="h-5 w-5" />
                  </div>

                  <div>
                    <p className="text-sm font-semibold">
                      Recurring transaction
                    </p>

                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      Schedule this transaction to repeat automatically.
                    </p>
                  </div>
                </div>

                <Switch
                  checked={Boolean(isRecurring)}
                  onCheckedChange={(checked) => {
                    setValue("isRecurring", checked, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });

                    if (!checked) {
                      setValue("recurringInterval", undefined, {
                        shouldValidate: true,
                        shouldDirty: true,
                      });
                    }
                  }}
                />
              </div>

              {isRecurring && (
                <div className="mt-4 space-y-2 border-t border-border pt-4">
                  <label className="text-sm font-medium">
                    Repeat frequency
                  </label>

                  <Select
                    onValueChange={(value) =>
                      setValue("recurringInterval", value, {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    }
                    value={recurringInterval || ""}
                  >
                    <SelectTrigger className="h-11 w-full rounded-xl sm:max-w-xs">
                      <SelectValue placeholder="Choose frequency" />
                    </SelectTrigger>

                    <SelectContent>
                      <SelectItem value="DAILY">Every day</SelectItem>
                      <SelectItem value="WEEKLY">Every week</SelectItem>
                      <SelectItem value="MONTHLY">Every month</SelectItem>
                      <SelectItem value="YEARLY">Every year</SelectItem>
                    </SelectContent>
                  </Select>

                  <FieldError>
                    {errors.recurringInterval?.message}
                  </FieldError>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-border bg-muted/20 px-5 py-4 sm:flex-row sm:justify-between sm:px-7">
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-xl sm:min-w-32"
              onClick={() => router.back()}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Cancel
            </Button>

            <Button
              type="submit"
              className="h-11 rounded-xl sm:min-w-52"
              disabled={transactionLoading || accounts.length === 0}
            >
              {transactionLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {editMode ? "Saving changes..." : "Creating transaction..."}
                </>
              ) : (
                <>
                  <Check className="mr-2 h-4 w-4" />
                  {editMode ? "Save changes" : "Create transaction"}
                </>
              )}
            </Button>
          </div>
        </section>

        <aside className="space-y-4">
          <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
            <div className="bg-linear-to-br from-violet-600 via-purple-600 to-indigo-600 p-5 text-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-white/75">
                  Preview
                </span>

                {type === "INCOME" ? (
                  <ArrowDownLeft className="h-5 w-5" />
                ) : (
                  <ArrowUpRight className="h-5 w-5" />
                )}
              </div>

              <p className="mt-5 text-xs text-white/75">
                {type === "INCOME" ? "Money received" : "Money spent"}
              </p>

              <p className="mt-1 break-all text-3xl font-bold tracking-tight tabular-nums">
                {formattedAmount}
              </p>

              <p className="mt-3 truncate text-sm text-white/80">
                {description?.trim() || "Transaction description"}
              </p>
            </div>

            <div className="space-y-4 p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <CreditCard className="h-4 w-4" />
                </div>

                <div className="min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Account
                  </p>

                  <p className="mt-1 truncate text-sm font-semibold">
                    {selectedAccount?.name || "No account selected"}
                  </p>

                  {selectedAccount && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Balance{" "}
                      {formatCurrency(
                        selectedAccount.balance,
                        selectedCurrency
                      )}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <CalendarDays className="h-4 w-4" />
                </div>

                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Date
                  </p>

                  <p className="mt-1 text-sm font-semibold">
                    {formattedDate}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <Wallet className="h-4 w-4" />
                </div>

                <div className="min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Category
                  </p>

                  <p className="mt-1 truncate text-sm font-semibold">
                    {categories.find((item) => item.id === categoryValue)?.name ||
                      "Not selected"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-muted/30 p-4">
            <p className="text-sm font-semibold">A quick note</p>

            <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
              Completed transactions immediately update the selected account
              balance. Make sure the account and amount are correct before saving.
            </p>
          </div>
        </aside>
      </div>

      {accounts.length === 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
          <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />

          <div>
            <p className="font-semibold">
              Create an account before adding a transaction
            </p>

            <p className="mt-1 leading-5 text-muted-foreground">
              Spendora records every transaction against an account so it can
              keep your balances accurate. Create one above to continue.
            </p>
          </div>
        </div>
      )}
    </form>
  );
}
