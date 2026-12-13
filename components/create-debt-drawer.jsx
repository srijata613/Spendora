
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createDebt } from "@/actions/debt";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerFooter,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function CreateDebtDrawer({
  children,
  currency = "USD",
}) {
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [balance, setBalance] = useState("");
  const [interestRate, setInterestRate] = useState("");
  const [minimumPayment, setMinimumPayment] = useState("");
  const [paymentDueDay, setPaymentDueDay] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleCreate(event) {
    event.preventDefault();

    if (
      !name.trim() ||
      !balance ||
      interestRate === "" ||
      minimumPayment === "" ||
      saving
    ) {
      return;
    }

    setSaving(true);

    try {
      const result = await createDebt({
        name,
        balance,
        interestRate,
        minimumPayment,
        paymentDueDay: paymentDueDay || null,
      });

      if (!result?.success) {
        throw new Error(
          result?.message || "Could not create debt."
        );
      }

      toast.success("Debt added.");

      setName("");
      setBalance("");
      setInterestRate("");
      setMinimumPayment("");
      setPaymentDueDay("");
      setOpen(false);

      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not create debt."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open={open}
      onOpenChange={setOpen}
    >
      <DrawerTrigger asChild>
        {children}
      </DrawerTrigger>

      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Add Debt</DrawerTitle>
        </DrawerHeader>

        <form
          onSubmit={handleCreate}
          className="space-y-3 p-4"
        >
          <div className="space-y-1">
            <label
              htmlFor="debt-name"
              className="text-sm font-medium"
            >
              Debt name
            </label>

            <Input
              id="debt-name"
              placeholder="Credit Card, Personal Loan..."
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
              htmlFor="debt-balance"
              className="text-sm font-medium"
            >
              Outstanding balance ({currency})
            </label>

            <Input
              id="debt-balance"
              type="number"
              min="0.01"
              max="9999999999.99"
              step="0.01"
              value={balance}
              onChange={(event) =>
                setBalance(event.target.value)
              }
              required
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="debt-interest"
              className="text-sm font-medium"
            >
              Annual interest rate (%)
            </label>

            <Input
              id="debt-interest"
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
              htmlFor="debt-minimum-payment"
              className="text-sm font-medium"
            >
              Minimum monthly payment ({currency})
            </label>

            <Input
              id="debt-minimum-payment"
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
              htmlFor="debt-due-day"
              className="text-sm font-medium"
            >
              Monthly payment due day (optional)
            </label>

            <Input
              id="debt-due-day"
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

            <p className="text-xs text-muted-foreground">
              Use a day from 1 to 28. This adds a monthly
              reminder to your Financial Calendar.
            </p>
          </div>

          <DrawerFooter className="px-0 pb-0">
            <Button
              type="submit"
              disabled={
                saving ||
                !name.trim() ||
                !balance ||
                interestRate === "" ||
                minimumPayment === ""
              }
            >
              {saving ? "Creating..." : "Create Debt"}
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
