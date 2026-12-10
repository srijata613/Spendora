
"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  CalendarClock,
  CheckCircle2,
  Trash2,
} from "lucide-react";

import {
  markBillPaid,
  deleteBill,
} from "@/actions/bills";

import { formatCurrency } from "@/lib/currency-format";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function UpcomingBills({ bills = [] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleMarkPaid = (id) => {
    startTransition(async () => {
      const result = await markBillPaid(id);

      if (!result?.success) {
        toast.error(result?.error || "Could not update bill.");
        return;
      }

      toast.success("Bill marked as paid.");
      router.refresh();
    });
  };

  const handleDelete = (id) => {
    if (!window.confirm("Delete this bill reminder?")) {
      return;
    }

    startTransition(async () => {
      const result = await deleteBill(id);

      if (!result?.success) {
        toast.error(result?.error || "Could not delete bill.");
        return;
      }

      toast.success("Bill reminder deleted.");
      router.refresh();
    });
  };

  if (!bills.length) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 py-6 text-sm text-muted-foreground">
          <CalendarClock className="h-5 w-5" />
          No upcoming or overdue bills.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          Upcoming Bills
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-3">
        {bills.map((bill) => (
          <div
            key={bill.id}
            className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0"
          >
            <div className="min-w-0">
              <p className="font-medium">{bill.name}</p>

              <p
                className={`text-xs ${
                  bill.isOverdue
                    ? "font-semibold text-red-600"
                    : "text-muted-foreground"
                }`}
              >
                {bill.isOverdue ? "Overdue · " : "Due · "}
                {new Date(bill.dueDate).toLocaleDateString()}
              </p>

              <p className="mt-1 text-sm font-semibold">
                {formatCurrency(bill.amount, bill.currency)}
              </p>

              {bill.recurringInterval && (
                <p className="text-xs text-muted-foreground">
                  Repeats {bill.recurringInterval.toLowerCase()}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => handleMarkPaid(bill.id)}
              >
                <CheckCircle2 className="mr-1 h-4 w-4" />
                Paid
              </Button>

              <Button
                size="icon"
                variant="ghost"
                aria-label={`Delete ${bill.name}`}
                disabled={isPending}
                onClick={() => handleDelete(bill.id)}
              >
                <Trash2 className="h-4 w-4 text-muted-foreground" />
              </Button>
            </div>
          </div>
        ))}

        <p className="pt-2 text-xs text-muted-foreground">
          Marking a bill as paid updates its reminder status. It does not
          create a transaction or change an account balance.
        </p>
      </CardContent>
    </Card>
  );
}
