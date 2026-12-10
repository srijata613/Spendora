
"use client";

import { useState } from "react";
import { useClerk } from "@clerk/nextjs";
import { toast } from "sonner";
import { deleteUserAccount } from "@/actions/delete-user";
import { Button } from "@/components/ui/button";

export default function DeleteAccountButton() {
  const [loading, setLoading] = useState(false);
  const { signOut } = useClerk();

  const handleDelete = async () => {
    const confirmed = window.confirm(
      "Are you sure? This permanently deletes your Spendora financial data and queues deletion of your authentication account."
    );

    if (!confirmed || loading) return;

    setLoading(true);

    try {
      const result = await deleteUserAccount();

      if (!result?.success) {
        toast.error(
          result?.error ||
            "Account deletion could not be completed."
        );
        return;
      }

      toast.success(
        "Your Spendora data has been deleted. Authentication cleanup will finish automatically."
      );

      await signOut();
      window.location.replace("/");
    } catch (error) {
      toast.error(
        error.message || "Could not delete your account."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      variant="destructive"
      onClick={handleDelete}
      disabled={loading}
    >
      {loading ? "Deleting..." : "Delete Account"}
    </Button>
  );
}
