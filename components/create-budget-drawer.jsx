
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
}) {
  const router = useRouter();

  const [amount, setAmount] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);

    try {
      const result = await updateBudget({ amount });

      if (!result?.success) {
        toast.error(
          result?.error || "Could not save your budget."
        );
        return;
      }

      toast.success("Monthly budget saved.");

      setAmount("");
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

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        {children}
      </DrawerTrigger>

      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Set Monthly Budget</DrawerTitle>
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
            onChange={(event) => setAmount(event.target.value)}
            required
          />

          <Button
            type="submit"
            className="w-full"
            disabled={saving}
          >
            {saving ? "Saving..." : "Save Budget"}
          </Button>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
