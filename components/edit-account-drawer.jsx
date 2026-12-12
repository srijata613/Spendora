
"use client";

import { useState } from "react";
import { Loader2, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { updateAccountDetails } from "@/actions/account-management";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function EditAccountDrawer({ account, children }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(account.name || "");
  const [type, setType] = useState(account.type);
  const [currency, setCurrency] = useState(
    account.currency || "USD"
  );
  const [saving, setSaving] = useState(false);

  const router = useRouter();

  function handleOpenChange(nextOpen) {
    if (nextOpen) {
      setName(account.name || "");
      setType(account.type);
      setCurrency(account.currency || "USD");
    }

    setOpen(nextOpen);
  }

  const transactionCount =
    account._count?.transactions ?? 0;

  const hasBalance =
    Math.abs(Number(account.balance || 0)) > 0.000001;

  const currencyLocked =
    transactionCount > 0 || hasBalance;

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);

    try {
      const result = await updateAccountDetails(account.id, {
        name,
        type,
        currency,
      });

      if (!result?.success) {
        throw new Error(
          result?.error || "Could not update this account."
        );
      }

      toast.success("Account details updated.");
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not update this account."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer open={open} onOpenChange={handleOpenChange}>
      <DrawerTrigger asChild>
        {children || (
          <Button type="button" variant="outline" size="sm">
            <Pencil className="mr-2 h-4 w-4" />
            Edit account
          </Button>
        )}
      </DrawerTrigger>

      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Edit account</DrawerTitle>
        </DrawerHeader>

        <form
          onSubmit={handleSubmit}
          className="space-y-5 px-4 pb-6"
        >
          <div className="space-y-2">
            <label
              htmlFor={`account-name-${account.id}`}
              className="text-sm font-medium"
            >
              Account name
            </label>

            <Input
              id={`account-name-${account.id}`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              required
              className="h-11 rounded-xl"
              placeholder="e.g. Everyday checking"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              Account type
            </label>

            <Select value={type} onValueChange={setType}>
              <SelectTrigger className="h-11 w-full rounded-xl">
                <SelectValue placeholder="Select account type" />
              </SelectTrigger>

              <SelectContent>
                <SelectItem value="CURRENT">
                  Current
                </SelectItem>
                <SelectItem value="SAVINGS">
                  Savings
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              Account currency
            </label>

            <Select
              value={currency}
              onValueChange={setCurrency}
              disabled={currencyLocked}
            >
              <SelectTrigger className="h-11 w-full rounded-xl">
                <SelectValue placeholder="Select currency" />
              </SelectTrigger>

              <SelectContent>
                <SelectItem value="USD">USD</SelectItem>
                <SelectItem value="INR">INR</SelectItem>
                <SelectItem value="EUR">EUR</SelectItem>
                <SelectItem value="GBP">GBP</SelectItem>
              </SelectContent>
            </Select>

            {currencyLocked ? (
              <p className="text-xs leading-5 text-muted-foreground">
                Currency is locked because this account has a
                balance or transaction history. Create another
                account to use a different currency.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Currency can be changed while the account is empty.
              </p>
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1 rounded-xl"
              onClick={() => setOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              className="flex-1 rounded-xl"
              disabled={saving || !name.trim()}
            >
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save changes"
              )}
            </Button>
          </div>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
