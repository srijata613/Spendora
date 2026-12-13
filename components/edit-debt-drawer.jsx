
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updateDebtDetails } from "@/actions/debt";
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

export default function EditDebtDrawer({
  debt,
  children,
}) {
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [name, setName] = useState(debt.name || "");
  const [interestRate, setInterestRate] = useState(
    String(debt.interestRate ?? "")
  );
  const [minimumPayment, setMinimumPayment] = useState(
    String(
      debt.originalMinimumPayment ??
      debt.minimumPayment ??
      0
    )
  );
  const [paymentDueDay, setPaymentDueDay] = useState(
    debt.paymentDueDay
      ? String(debt.paymentDueDay)
      : ""
  );

  const [saving, setSaving] = useState(false);

  function handleOpenChange(nextOpen) {
    if (nextOpen) {
      setName(debt.name || "");
      setInterestRate(String(debt.interestRate ?? ""));
      setMinimumPayment(
        String(
          debt.originalMinimumPayment ??
          debt.minimumPayment ??
          0
        )
      );
      setPaymentDueDay(
        debt.paymentDueDay
          ? String(debt.paymentDueDay)
          : ""
      );
    }

    setOpen(nextOpen);
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);

    try {
      const result = await updateDebtDetails(debt.id, {
        name,
        interestRate,
        minimumPayment,
        paymentDueDay: paymentDueDay || null,
      });

      if (!result?.success) {
        throw new Error(
          result?.message || "Could not update debt."
        );
      }

      toast.success("Debt details updated.");
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not update debt."
      );
    } finally {
      setSaving(false);
    }
  }

  const currency =
    debt.originalCurrency || debt.currency || "USD";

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
          <DrawerTitle>Edit Debt</DrawerTitle>
        </DrawerHeader>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 p-4"
        >
          <div className="space-y-1">
            <label
              htmlFor={`edit-debt-name-${debt.id}`}
              className="text-sm font-medium"
            >
              Debt name
            </label>

            <Input
              id={`edit-debt-name-${debt.id}`}
              value={name}
              onChange={(event) =>
                setName(event.target.value)
              }
              maxLength={100}
              required
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor={`edit-debt-interest-${debt.id}`}
              className="text-sm font-medium"
            >
              Annual interest rate (%)
            </label>

            <Input
              id={`edit-debt-interest-${debt.id}`}
              type="number"
              min="0"
              max="1000"
              step="0.01"
              value={interestRate}
              onChange={(event) =>
                setInterestRate(event.target.value)
              }
              required
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor={`edit-debt-minimum-${debt.id}`}
              className="text-sm font-medium"
            >
              Minimum monthly payment ({currency})
            </label>

            <Input
              id={`edit-debt-minimum-${debt.id}`}
              type="number"
              min="0"
              max="9999999999.99"
              step="0.01"
              value={minimumPayment}
              onChange={(event) =>
                setMinimumPayment(event.target.value)
              }
              required
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor={`edit-debt-due-day-${debt.id}`}
              className="text-sm font-medium"
            >
              Monthly payment due day (optional)
            </label>

            <Input
              id={`edit-debt-due-day-${debt.id}`}
              type="number"
              min="1"
              max="28"
              step="1"
              value={paymentDueDay}
              onChange={(event) =>
                setPaymentDueDay(event.target.value)
              }
              placeholder="Example: 5"
            />
          </div>

          <div className="rounded-lg border bg-muted/40 p-3">
            <p className="text-xs text-muted-foreground">
              Outstanding balance
            </p>

            <p className="mt-1 font-semibold">
              {new Intl.NumberFormat("en-IN", {
                style: "currency",
                currency,
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }).format(
                Number(
                  debt.originalBalance ?? debt.balance
                )
              )}
            </p>

            <p className="mt-1 text-xs text-muted-foreground">
              To preserve your repayment history, the balance
              is changed only by recording payments.
            </p>
          </div>

          <DrawerFooter className="px-0 pb-0">
            <Button
              type="submit"
              className="w-full"
              disabled={saving || !name.trim()}
            >
              {saving ? "Saving..." : "Save Changes"}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
