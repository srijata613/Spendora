
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createBill } from "@/actions/bills";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function CreateBillDrawer({
  children,
  currency = "USD",
}) {
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [recurringInterval, setRecurringInterval] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);

    try {
      const result = await createBill({
        name,
        amount,
        dueDate,
        recurringInterval: recurringInterval || null,
      });

      if (!result?.success) {
        toast.error(
          result?.error || "Could not save this bill."
        );
        return;
      }

      toast.success("Bill reminder added.");

      setName("");
      setAmount("");
      setDueDate("");
      setRecurringInterval("");
      setOpen(false);

      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not save this bill."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        {children}
      </DrawerTrigger>

      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Add Bill Reminder</DrawerTitle>
        </DrawerHeader>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 p-6"
        >
          <Input
            placeholder="Bill name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={120}
            required
          />

          <label
            htmlFor="bill-amount"
            className="text-sm font-medium"
          >
            Amount ({currency})
          </label>

          <Input
            id="bill-amount"
            type="number"
            min="0.01"
            max="9999999999.99"
            step="0.01"
            placeholder={`Amount in ${currency}`}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            required
          />

          <Input
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            required
          />

          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={recurringInterval}
            onChange={(event) =>
              setRecurringInterval(event.target.value)
            }
          >
            <option value="">One-time bill</option>
            <option value="DAILY">Daily</option>
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
            <option value="YEARLY">Yearly</option>
          </select>

          <p className="text-xs text-muted-foreground">
            Bill amounts use your Spendora reporting currency.
            Recurring bills move to their next due date after
            you mark them paid.
          </p>

          <Button
            type="submit"
            className="w-full"
            disabled={saving}
          >
            {saving ? "Saving..." : "Save Bill"}
          </Button>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
