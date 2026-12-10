
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createCategoryBudget } from "@/actions/category-budget";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerFooter,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function CreateCategoryBudgetDrawer({
  children,
  currency = "USD",
}) {
  const router = useRouter();

  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleCreate = async (event) => {
    event.preventDefault();

    if (!category.trim() || !amount || saving) return;

    setSaving(true);

    try {
      await createCategoryBudget({ category, amount });

      toast.success("Category budget created.");

      setCategory("");
      setAmount("");
      setOpen(false);

      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not create category budget."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        {children}
      </DrawerTrigger>

      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Create Category Budget</DrawerTitle>
        </DrawerHeader>

        <form
          onSubmit={handleCreate}
          className="space-y-4 p-4"
        >
          <Input
            placeholder="Category"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            maxLength={80}
            required
          />

          <Input
            type="number"
            min="0.01"
            max="9999999999.99"
            step="0.01"
            placeholder={`Budget amount (${currency})`}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            required
          />

          <DrawerFooter>
            <Button type="submit" disabled={saving}>
              {saving ? "Creating..." : "Create Budget"}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
