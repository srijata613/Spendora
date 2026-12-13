"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updateCategoryBudget } from "@/actions/category-budget";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function EditCategoryBudgetDrawer({
  budget,
  children,
  disabled = false,
}) {
  const router = useRouter();

  const [amount, setAmount] = useState(
    budget.amount == null
      ? ""
      : String(budget.amount)
  );

  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (saving || !amount || disabled) return;

    setSaving(true);

    try {
      await updateCategoryBudget(budget.id, amount);

      toast.success("Category budget updated.");
      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not update category budget."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {children}

      <div className="flex items-center gap-2">
        <Input
          type="number"
          min="0.01"
          max="9999999999.99"
          step="0.01"
          value={amount}
          onChange={(event) =>
            setAmount(event.target.value)
          }
          className="w-28"
          placeholder={`Amount (${budget.currency || "USD"})`}
          aria-label={`Budget amount in ${budget.currency || "USD"}`}
          disabled={disabled}
        />

        <Button
          size="sm"
          onClick={handleSave}
          disabled={disabled || saving || !amount}
        >
          {saving ? "Saving..." : "Save"}
        </Button>
      </div>
    </div>
  );
}