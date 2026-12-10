"use client";

import { useState, useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import useFetch from "@/hooks/use-fetch";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  DrawerClose,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { createAccount } from "@/actions/dashboard";
import { accountSchema } from "@/app/lib/schema";

export function CreateAccountDrawer({ children }) {
  const [open, setOpen] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
    control,
    setValue,
    reset,
  } = useForm({
    resolver: zodResolver(accountSchema),
    defaultValues: {
      name: "",
      type: "CURRENT",
      balance: "",
      currency: "USD",
      isDefault: false,
    },
  });

  const accountType = useWatch({
    control,
    name: "type",
  });

  const currency = useWatch({
    control,
    name: "currency",
  });

  const isDefault = useWatch({
    control,
    name: "isDefault",
  });

  const {
    loading: createAccountLoading,
    fn: createAccountFn,
    error,
  } = useFetch(createAccount);

  const onSubmit = async (data) => {
    const result = await createAccountFn(data);

    if (result) {
      toast.success("Account created successfully");
      reset();
      setOpen(false);
    }
  };

  useEffect(() => {
    if (error) {
      toast.error(error.message || "Failed to create account");
    }
  }, [error]);

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>{children}</DrawerTrigger>

      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Create New Account</DrawerTitle>
        </DrawerHeader>

        <div className="px-4 pb-4">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {/* Account Name */}
            <div className="space-y-2">
              <label className="text-sm font-medium">
                Account Name
              </label>

              <Input
                placeholder="e.g., Main Checking"
                {...register("name")}
              />

              {errors.name && (
                <p className="text-sm text-red-500">
                  {errors.name.message}
                </p>
              )}
            </div>

            {/* Account Type */}
            <div className="space-y-2">
              <label className="text-sm font-medium">
                Account Type
              </label>

              <Select
                onValueChange={(value) => setValue("type", value)}
                value={accountType}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>

                <SelectContent>
                  <SelectItem value="CURRENT">Current</SelectItem>
                  <SelectItem value="SAVINGS">Savings</SelectItem>
                </SelectContent>
              </Select>

              {errors.type && (
                <p className="text-sm text-red-500">
                  {errors.type.message}
                </p>
              )}
            </div>

            {/* Initial Balance */}
            <div className="space-y-2">
              <label className="text-sm font-medium">
                Initial Balance
              </label>

              <Input
                type="number"
                step="0.01"
                placeholder="0.00"
                {...register("balance")}
              />

              {errors.balance && (
                <p className="text-sm text-red-500">
                  {errors.balance.message}
                </p>
              )}
            </div>

            {/* Currency */}
            <div className="space-y-2">
              <label className="text-sm font-medium">
                Currency
              </label>

              <Select
                onValueChange={(value) => setValue("currency", value)}
                value={currency}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select currency" />
                </SelectTrigger>

                <SelectContent>
                  <SelectItem value="USD">USD</SelectItem>
                  <SelectItem value="INR">INR</SelectItem>
                  <SelectItem value="EUR">EUR</SelectItem>
                  <SelectItem value="GBP">GBP</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Default Account */}
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <label className="text-base font-medium cursor-pointer">
                  Set as Default
                </label>

                <p className="text-sm text-muted-foreground">
                  This account will be selected by default for transactions
                </p>
              </div>

              <Switch
                checked={Boolean(isDefault)}
                onCheckedChange={(checked) =>
                  setValue("isDefault", checked)
                }
              />
            </div>

            {/* Actions */}
            <div className="flex gap-4 pt-4">
              <DrawerClose asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                >
                  Cancel
                </Button>
              </DrawerClose>

              <Button
                type="submit"
                className="flex-1"
                disabled={createAccountLoading}
              >
                {createAccountLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Create Account"
                )}
              </Button>
            </div>
          </form>
        </div>
      </DrawerContent>
    </Drawer>
  );
}