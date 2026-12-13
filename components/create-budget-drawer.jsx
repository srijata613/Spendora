"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updateBudget } from "@/actions/budget";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function CreateBudgetDrawer({
  children,
  currency = "USD",
  initialAmount = 0,
}) {
  const router = useRouter();

  const [amount, setAmount] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  function handleOpenChange(nextOpen) {
    if (nextOpen) {
      setAmount(
        Number(initialAmount) > 0
          ? String(initialAmount)
          : ""
      );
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
      numericAmount > 9_999_999_999.99
    ) {
      toast.error("Enter a valid monthly budget amount.");
      return;
    }

    setSaving(true);

    try {
      const result = await updateBudget({
        amount: numericAmount,
      });

      if (!result?.success) {
        toast.error(
          result?.error || "Could not save your budget."
        );
        return;
      }

      toast.success("Monthly budget saved.");
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not save your budget."
      );
    } finally {
      setSaving(false);
    }
  }

  const isEditing = Number(initialAmount) > 0;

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
            {isEditing
              ? "Edit Monthly Budget"
              : "Set Monthly Budget"}
          </DrawerTitle>
        </DrawerHeader>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 p-6"
        >
          <label
            className="text-sm font-medium"
            htmlFor="monthly-budget-amount"
          >
            Monthly limit ({currency})
          </label>

          <Input
            id="monthly-budget-amount"
            type="number"
            min="0.01"
            max="9999999999.99"
            step="0.01"
            placeholder={`Budget amount in ${currency}`}
            value={amount}
            onChange={(event) =>
              setAmount(event.target.value)
            }
            required
          />

          <Button
            type="submit"
            className="w-full"
            disabled={saving || !amount}
          >
            {saving
              ? "Saving..."
              : isEditing
                ? "Save Changes"
                : "Set Budget"}
          </Button>
        </form>
      </DrawerContent>
    </Drawer>
  );
}