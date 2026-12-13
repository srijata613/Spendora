
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { recordDebtPayment } from "@/actions/debt";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  DrawerFooter,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/currency-format";

export default function DebtPaymentDrawer({
  debt,
  children,
}) {
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const currency =
    debt.originalCurrency || debt.currency || "USD";

  const currentBalance = Number(
    debt.originalBalance ?? debt.balance
  );

  function handleOpenChange(nextOpen) {
    if (!nextOpen && !saving) {
      setAmount("");
      setNote("");
    }

    setOpen(nextOpen);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) return;

    const numericAmount = Number(amount);

    if (
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0 ||
      numericAmount > currentBalance
    ) {
      toast.error(
        "Enter a payment amount no greater than the outstanding balance."
      );
      return;
    }

    setSaving(true);

    try {
      const result = await recordDebtPayment({
        debtId: debt.id,
        amount: numericAmount,
        note,
      });

      if (!result?.success) {
        throw new Error(
          result?.message || "Could not record payment."
        );
      }

      toast.success("Debt payment recorded.");

      setAmount("");
      setNote("");
      setOpen(false);

      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not record payment."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open={open}
      onOpenChange={handleOpenChange}
    >
      <DrawerTrigger asChild>
        {children}
      </DrawerTrigger>

      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>
            Record Payment · {debt.name}
          </DrawerTitle>
        </DrawerHeader>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 p-4"
        >
          <div className="rounded-lg bg-muted/50 p-3">
            <p className="text-xs text-muted-foreground">
              Current outstanding balance
            </p>

            <p className="mt-1 text-lg font-semibold">
              {formatCurrency(currentBalance, currency)}
            </p>
          </div>

          <div className="space-y-1">
            <label
              htmlFor={`debt-payment-${debt.id}`}
              className="text-sm font-medium"
            >
              Payment amount ({currency})
            </label>

            <Input
              id={`debt-payment-${debt.id}`}
              type="number"
              min="0.01"
              max={currentBalance}
              step="0.01"
              value={amount}
              onChange={(event) =>
                setAmount(event.target.value)
              }
              required
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor={`debt-payment-note-${debt.id}`}
              className="text-sm font-medium"
            >
              Note (optional)
            </label>

            <Input
              id={`debt-payment-note-${debt.id}`}
              value={note}
              onChange={(event) =>
                setNote(event.target.value)
              }
              maxLength={200}
              placeholder="e.g. December repayment"
            />
          </div>

          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            This updates the debt balance and saves a repayment
            record. It does not deduct money from a bank account
            or create an expense transaction. Record the actual
            cash outflow separately under Transactions.
          </div>

          <DrawerFooter className="px-0 pb-0">
            <Button
              type="submit"
              className="w-full"
              disabled={saving || !amount}
            >
              {saving ? "Recording..." : "Record Payment"}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}