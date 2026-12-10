"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteUserAccount } from "@/actions/delete-user";
import { Button } from "@/components/ui/button";

export default function DeleteAccountButton() {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleDelete = async () => {
    const confirmDelete = window.confirm(
      "Are you sure? This will permanently delete your account and all data."
    );

    if (!confirmDelete) return;

    setLoading(true);

    await deleteUserAccount();

    router.push("/");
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