"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, Loader2 } from "lucide-react";
import { inviteMember } from "@/actions/account-members";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { toast } from "sonner";

export default function InviteMemberDrawer({ accountId }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();

  async function handleInvite(event) {
    event.preventDefault();

    if (submitting) return;

    const normalizedEmail = email.trim();

    if (!normalizedEmail) {
      toast.error("Enter the email address of an existing Spendora user.");
      return;
    }

    setSubmitting(true);

    try {
      const result = await inviteMember(accountId, normalizedEmail);

      if (!result?.success) {
        throw new Error(
          result?.message || "Could not add this member."
        );
      }

      toast.success("Member added. They now have access to this account.");
      setEmail("");
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error.message || "Could not add this member.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        <Button size="sm">
          <UserPlus className="mr-2 h-4 w-4" />
          Add member
        </Button>
      </DrawerTrigger>

      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Add a member</DrawerTitle>
        </DrawerHeader>

        <form onSubmit={handleInvite} className="space-y-4 p-4 pb-8">
          <div className="space-y-2">
            <label
              htmlFor={`member-email-${accountId}`}
              className="text-sm font-medium"
            >
              Spendora account email
            </label>
            <Input
              id={`member-email-${accountId}`}
              type="email"
              placeholder="name@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              maxLength={254}
              required
              disabled={submitting}
            />
            <p className="text-xs leading-5 text-muted-foreground">
              The person must already have a Spendora account. Adding them
              grants access immediately with the Member role.
            </p>
          </div>

          <Button
            type="submit"
            className="w-full"
            disabled={submitting || !email.trim()}
          >
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Adding member...
              </>
            ) : (
              "Add member"
            )}
          </Button>
        </form>
      </DrawerContent>
    </Drawer>
  );
}