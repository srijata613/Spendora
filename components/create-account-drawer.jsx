"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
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

export function CreateAccountDrawer({ children, onCreated }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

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

  const accountType = useWatch({ control, name: "type" });
  const currency = useWatch({ control, name: "currency" });
  const isDefault = useWatch({ control, name: "isDefault" });

  const {
    loading: createAccountLoading,
    fn: createAccountFn,
  } = useFetch(createAccount);

  const onSubmit = async (data) => {
    const result = await createAccountFn(data);

    // A server action can resolve while returning { success: false }.
    // Never treat that response as successful account creation.
    if (!result?.success || !result?.data?.id) {
      if (result && !result.success) {
        toast.error(result.message || "Failed to create account.");
      }

      return;
    }

    const createdAccount = {
      ...result.data,
      balance: Number(result.data.balance),
      currency: result.data.currency || data.currency || "USD",
      isDefault: Boolean(result.data.isDefault),
      isShared: false,
      memberRole: "OWNER",
    };

    toast.success("Account created successfully");

    reset();
    setOpen(false);

    // Update the transaction form immediately.
    onCreated?.(createdAccount);

    // Refresh server-rendered account data.
    router.refresh();
  };

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>{children}</DrawerTrigger>

      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Create new account</DrawerTitle>
        </DrawerHeader>

        <div className="px-4 pb-5">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">
                Account name
              </label>

              <Input
                placeholder="e.g. Everyday checking"
                autoFocus
                {...register("name")}
              />

              {errors.name && (
                <p className="text-sm text-red-500">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Account type
                </label>

                <Select
                  onValueChange={(value) =>
                    setValue("type", value, {
                      shouldValidate: true,
                    })
                  }
                  value={accountType}
                >
                  <SelectTrigger className="h-11 w-full rounded-xl">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>

                  <SelectContent>
                    <SelectItem value="CURRENT">Current</SelectItem>
                    <SelectItem value="SAVINGS">Savings</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Currency
                </label>

                <Select
                  onValueChange={(value) =>
                    setValue("currency", value, {
                      shouldValidate: true,
                    })
                  }
                  value={currency}
                >
                  <SelectTrigger className="h-11 w-full rounded-xl">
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
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">
                Opening balance
              </label>

              <Input
                type="number"
                min="-9999999999.99"
                max="9999999999.99"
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

            <div className="flex items-center justify-between rounded-2xl border border-border bg-muted/30 p-4">
              <div className="pr-4">
                <p className="text-sm font-medium">
                  Set as default account
                </p>

                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Use this account automatically when adding transactions.
                </p>
              </div>

              <Switch
                checked={Boolean(isDefault)}
                onCheckedChange={(checked) =>
                  setValue("isDefault", checked, {
                    shouldDirty: true,
                  })
                }
              />
            </div>

            <div className="flex gap-3 pt-2">
              <DrawerClose asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 rounded-xl"
                >
                  Cancel
                </Button>
              </DrawerClose>

              <Button
                type="submit"
                className="flex-1 rounded-xl"
                disabled={createAccountLoading}
              >
                {createAccountLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Create account"
                )}
              </Button>
            </div>
          </form>
        </div>
      </DrawerContent>
    </Drawer>
  );
}