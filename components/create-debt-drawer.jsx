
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
  DrawerClose,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function CreateDebtDrawer({
  children,
  currency = "USD",
}) {
  const router = useRouter();

  const [name, setName] = useState("");
  const [balance, setBalance] = useState("");
  const [interestRate, setInterestRate] = useState("");
  const [minimumPayment, setMinimumPayment] = useState("");
  const [saving, setSaving] = useState(false);

  const handleCreate = async () => {
    if (!name.trim() || !balance || saving) return;

    setSaving(true);

    try {
      const result = await createDebt({
        name,
        balance,
        interestRate,
        minimumPayment,
      });

      if (!result?.success) {
        toast.error(
          result?.message || "Could not create debt."
        );
        return;
      }

      toast.success("Debt added.");

      setName("");
      setBalance("");
      setInterestRate("");
      setMinimumPayment("");

      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not create debt."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer>
      <DrawerTrigger asChild>
        {children}
      </DrawerTrigger>

      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Add Debt</DrawerTitle>
        </DrawerHeader>

        <div className="space-y-3 p-4">
          <Input
            placeholder="Debt name (Credit Card, Loan...)"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
          />

          <Input
            placeholder={`Outstanding balance (${currency})`}
            type="number"
            min="0.01"
            max="9999999999.99"
            step="0.01"
            value={balance}
            onChange={(event) => setBalance(event.target.value)}
          />

          <Input
            placeholder="Interest rate (%)"
            type="number"
            min="0"
            max="1000"
            step="0.01"
            value={interestRate}
            onChange={(event) => setInterestRate(event.target.value)}
          />

          <Input
            placeholder={`Minimum payment (${currency})`}
            type="number"
            min="0"
            max="9999999999.99"
            step="0.01"
            value={minimumPayment}
            onChange={(event) => setMinimumPayment(event.target.value)}
          />
        </div>

        <DrawerFooter>
          <Button
            onClick={handleCreate}
            disabled={saving || !name.trim() || !balance}
          >
            {saving ? "Creating..." : "Create Debt"}
          </Button>

          <DrawerClose asChild>
            <Button variant="outline">Cancel</Button>
          </DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
