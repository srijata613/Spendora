"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { LogOut, UserRound, UserRoundMinus } from "lucide-react";
import { toast } from "sonner";

import {
  leaveSharedAccount,
  removeAccountMember,
} from "@/actions/account-management";
import InviteMemberDrawer from "@/components/invite-member-drawer";
import { Button } from "@/components/ui/button";

export function AccountSharingPanel({
  accountId,
  members = [],
  currentUserId,
  isOwner,
}) {
  const [busyMemberId, setBusyMemberId] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const router = useRouter();

  async function handleRemoveMember(member) {
    if (busyMemberId) return;

    const memberName =
      member.user?.name || member.user?.email || "this member";

    const confirmed = window.confirm(
      `Remove ${memberName} from this account? They will lose access to the account and its transaction history.`
    );

    if (!confirmed) return;

    setBusyMemberId(member.user.id);

    try {
      const result = await removeAccountMember(
        accountId,
        member.user.id
      );

      if (!result?.success) {
        throw new Error(
          result?.error || "Could not remove this member."
        );
      }

      toast.success(`${memberName} was removed from the account.`);
      router.refresh();
    } catch (error) {
      toast.error(error.message || "Could not remove this member.");
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleLeaveAccount() {
    if (leaving) return;

    const confirmed = window.confirm(
      "Leave this shared account? You will lose access to its balance and transaction history."
    );

    if (!confirmed) return;

    setLeaving(true);

    try {
      const result = await leaveSharedAccount(accountId);

      if (!result?.success) {
        throw new Error(
          result?.error || "Could not leave this account."
        );
      }

      toast.success("You left the shared account.");
      router.replace("/dashboard");
      router.refresh();
    } catch (error) {
      toast.error(error.message || "Could not leave this account.");
    } finally {
      setLeaving(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Account access</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {isOwner
              ? "You own this account and control who can access it."
              : "You have member access to this shared account."}
          </p>
        </div>

        {isOwner && <InviteMemberDrawer accountId={accountId} />}
      </div>

      <div className="divide-y rounded-xl border">
        {members.map((member) => {
          const isCurrentUser = member.user.id === currentUserId;
          const displayName =
            member.user.name || member.user.email || "Spendora user";
          const isMember = member.role === "MEMBER";

          return (
            <div
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                {member.user.imageUrl ? (
                  <Image
                    src={member.user.imageUrl}
                    alt=""
                    width={36}
                    height={36}
                    unoptimized
                    className="h-9 w-9 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted">
                    <UserRound className="h-4 w-4 text-muted-foreground" />
                  </div>
                )}

                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {displayName}
                    {isCurrentUser && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        You
                      </span>
                    )}
                  </p>
                  {member.user.name && member.user.email && (
                    <p className="truncate text-xs text-muted-foreground">
                      {member.user.email}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
                  {member.role === "OWNER" ? "Owner" : "Member"}
                </span>

                {isOwner && isMember && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:text-destructive"
                    title={`Remove ${displayName}`}
                    aria-label={`Remove ${displayName} from account`}
                    disabled={busyMemberId !== null}
                    onClick={() => handleRemoveMember(member)}
                  >
                    <UserRoundMinus className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          );
        })}

        {members.length === 0 && (
          <div className="p-4 text-sm text-muted-foreground">
            No account members were found. Refresh the page after the account
            membership migration has been applied.
          </div>
        )}
      </div>

      {!isOwner && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleLeaveAccount}
            disabled={leaving}
          >
            <LogOut className="mr-2 h-4 w-4" />
            {leaving ? "Leaving..." : "Leave account"}
          </Button>
        </div>
      )}
    </section>
  );
}