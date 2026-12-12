"use client";

import { useEffect } from "react";
import {
  ArrowUpRight,
  ArrowDownRight,
  Trash2,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useFetch from "@/hooks/use-fetch";

import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { updateDefaultAccount } from "@/actions/account";
import { deleteAccount } from "@/actions/delete-account";
import { toast } from "sonner";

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

export function AccountCard({ account, currentUserId }) {
  const {
    name,
    type,
    balance,
    currency,
    id,
    isDefault,
    userId,
    members,
  } = account;

  const isOwner = userId === currentUserId;
  const router = useRouter();

  const {
    loading: updateDefaultLoading,
    fn: updateDefaultFn,
    data: updatedAccount,
    error,
  } = useFetch(updateDefaultAccount);

  const {
    loading: deleteLoading,
    fn: deleteAccountFn,
    data: deletedAccount,
    error: deleteError,
  } = useFetch(deleteAccount);

  const handleDefaultChange = async (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (!isOwner) return;

    if (isDefault) {
      toast.warning("You need at least 1 default account");
      return;
    }

    await updateDefaultFn(id);
  };

  const handleDelete = async (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (!isOwner || deleteLoading) return;

    const confirmDelete = window.confirm(
      "Delete this account and all associated transactions? This cannot be undone."
    );

    if (!confirmDelete) return;

    await deleteAccountFn(id);
  };

  useEffect(() => {
    if (!updatedAccount) return;

    if (updatedAccount.success) {
      toast.success("Default account updated successfully");
      router.refresh();
    } else if (updatedAccount.error) {
      toast.error(updatedAccount.error);
    }
  }, [updatedAccount, router]);

  useEffect(() => {
    if (error) {
      toast.error(error.message || "Failed to update default account");
    }
  }, [error]);

  useEffect(() => {
    if (!deletedAccount) return;

    if (deletedAccount.success) {
      toast.success("Account deleted successfully");
      router.refresh();
    } else if (deletedAccount.error) {
      toast.error(deletedAccount.error);
    }
  }, [deletedAccount, router]);

  useEffect(() => {
    if (deleteError) {
      toast.error(deleteError.message || "Failed to delete account");
    }
  }, [deleteError]);

  return (
    <Card className="group relative transition-shadow hover:shadow-md">
      {isOwner && (
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleteLoading}
          aria-label={`Delete ${name} account`}
          title={`Delete ${name} account`}
          className="absolute right-3 top-3 z-10 rounded-md p-1 text-red-500 opacity-0 transition hover:bg-red-50 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 group-hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}

      <Link href={`/account/${id}`} className="block">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 pr-10">
          <div className="flex min-w-0 items-center gap-2">
            <CardTitle className="truncate text-sm font-medium capitalize">
              {name}
            </CardTitle>

            {!isOwner && (
              <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                Shared
              </span>
            )}

            {isOwner && isDefault && (
              <span className="shrink-0 rounded-md bg-primary/10 px-2 py-0.5 text-[10px] text-primary">
                Default
              </span>
            )}
          </div>

          {isOwner && (
            <div
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.stopPropagation();
                }
              }}
            >
              <Switch
                checked={Boolean(isDefault)}
                onClick={handleDefaultChange}
                disabled={updateDefaultLoading || deleteLoading}
                aria-label={`Set ${name} as default account`}
              />
            </div>
          )}
        </CardHeader>

        <CardContent>
          <div className="text-2xl font-bold">
            {formatCurrency(balance, currency || "USD")}
          </div>

          <p className="text-xs text-muted-foreground">
            {type.charAt(0) + type.slice(1).toLowerCase()} Account
          </p>

          {members?.length > 1 && (
            <div className="mt-3 flex -space-x-2">
              {members.slice(0, 4).map((member) => (
                <Image
                  key={member.id}
                  src={member.user.imageUrl || "/avatar.png"}
                  alt={
                    member.user.email
                      ? `Avatar of ${member.user.email}`
                      : "Account member avatar"
                  }
                  width={24}
                  height={24}
                  unoptimized
                  className="h-6 w-6 rounded-full border"
                  title={member.user.email}
                />
              ))}
            </div>
          )}
        </CardContent>

        <CardFooter className="flex justify-between text-sm text-muted-foreground">
          <div className="flex items-center">
            <ArrowUpRight className="mr-1 h-4 w-4 text-green-500" />
            Income
          </div>

          <div className="flex items-center">
            <ArrowDownRight className="mr-1 h-4 w-4 text-red-500" />
            Expense
          </div>
        </CardFooter>
      </Link>
    </Card>
  );
}