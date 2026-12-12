"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Pencil, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { deleteAccount } from "@/actions/delete-account";
import { Button } from "@/components/ui/button";
import { EditAccountDrawer } from "@/components/edit-account-drawer";

export function AccountOwnerActions({
  account,
  compact = false,
}) {
  const [deleting, setDeleting] = useState(false);

  const router = useRouter();
  const pathname = usePathname();

  async function handleDelete() {
    if (deleting) return;

    const confirmed = window.confirm(
      `Delete "${account.name}" and all transactions belonging to it? This cannot be undone.`
    );

    if (!confirmed) return;

    setDeleting(true);

    try {
      const result = await deleteAccount(account.id);

      if (!result?.success) {
        throw new Error(
          result?.error || "Could not delete this account."
        );
      }

      toast.success("Account deleted.");

      if (pathname === `/account/${account.id}`) {
        router.replace("/dashboard");
      }

      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not delete this account."
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex items-center gap-1.5">
      <EditAccountDrawer account={account}>
        <Button
          type="button"
          variant="outline"
          size={compact ? "icon" : "sm"}
          className="rounded-lg"
          title="Edit account"
          aria-label={`Edit ${account.name}`}
          disabled={deleting}
        >
          <Pencil className="h-4 w-4" />
          {!compact && <span className="ml-2">Edit</span>}
        </Button>
      </EditAccountDrawer>

      <Button
        type="button"
        variant="outline"
        size={compact ? "icon" : "sm"}
        className="rounded-lg text-destructive hover:text-destructive"
        onClick={handleDelete}
        disabled={deleting}
        title="Delete account"
        aria-label={`Delete ${account.name}`}
      >
        {deleting ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Trash2 className="h-4 w-4" />
        )}

        {!compact && <span className="ml-2">Delete</span>}
      </Button>
    </div>
  );
}