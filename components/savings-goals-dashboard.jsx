
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  createSavingsGoal,
  updateSavingsGoal,
  recordSavingsContribution,
  updateSavingsGoalStatus,
} from "@/actions/savings-goals";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Target,
  Plus,
  Pencil,
  Pause,
  Play,
  Archive,
  PiggyBank,
} from "lucide-react";

function money(value, currency) {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(Number(value || 0));
  } catch {
    return `${value} ${currency}`;
  }
}

function dateInput(value) {
  if (!value) return "";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? ""
    : date.toISOString().slice(0, 10);
}

function GoalCard({
  goal,
  accounts,
  transactions,
}) {
  const router = useRouter();

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(goal.name);
  const [editDescription, setEditDescription] =
    useState(goal.description || "");
  const [editTarget, setEditTarget] = useState(
    String(goal.targetAmount)
  );
  const [editTargetDate, setEditTargetDate] = useState(
    dateInput(goal.targetDate)
  );
  const [editRecurringAmount, setEditRecurringAmount] =
    useState(
      goal.recurringContributionAmount === null
        ? ""
        : String(goal.recurringContributionAmount)
    );
  const [editFrequency, setEditFrequency] = useState(
    goal.contributionFrequency || ""
  );
  const [editNextDate, setEditNextDate] = useState(
    dateInput(goal.nextContributionDate)
  );

  const [accountId, setAccountId] = useState(
    accounts[0]?.id || ""
  );
  const [transactionId, setTransactionId] = useState("");
  const [contributionAmount, setContributionAmount] =
    useState("");
  const [contributionNote, setContributionNote] =
    useState("");

  const [saving, setSaving] = useState(false);
  const [recording, setRecording] = useState(false);
  const [changingStatus, setChangingStatus] =
    useState(false);

  const currency = goal.currency || "USD";
  const totalSaved = Number(goal.totalSaved || 0);
  const target = Number(goal.targetAmount);
  const percentage =
    target > 0 ? (totalSaved / target) * 100 : 0;
  const remaining = Math.max(target - totalSaved, 0);

  const availableTransactions = transactions.filter(
    (transaction) =>
      transaction.accountId === accountId
  );

  async function handleUpdate(event) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);

    try {
      const result = await updateSavingsGoal(goal.id, {
        name: editName,
        description: editDescription || null,
        targetAmount: editTarget,
        targetDate: editTargetDate || null,
        recurringContributionAmount:
          editRecurringAmount === ""
            ? null
            : editRecurringAmount,
        contributionFrequency:
          editFrequency || null,
        nextContributionDate:
          editNextDate || null,
      });

      if (!result?.success) {
        throw new Error(
          result?.error || "Could not update goal."
        );
      }

      toast.success("Savings goal updated.");
      setEditing(false);
      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not update savings goal."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleContribution(event) {
    event.preventDefault();

    if (recording) return;

    setRecording(true);

    try {
      const result = await recordSavingsContribution({
        goalId: goal.id,
        amount: contributionAmount,
        accountId,
        transactionId: transactionId || null,
        note: contributionNote || null,
      });

      if (!result?.success) {
        throw new Error(
          result?.error || "Could not record contribution."
        );
      }

      toast.success("Savings contribution recorded.");

      setContributionAmount("");
      setContributionNote("");
      setTransactionId("");

      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not record contribution."
      );
    } finally {
      setRecording(false);
    }
  }

  async function handleStatus(nextStatus) {
    if (changingStatus) return;

    setChangingStatus(true);

    try {
      const result = await updateSavingsGoalStatus(
        goal.id,
        nextStatus
      );

      if (!result?.success) {
        throw new Error(
          result?.error || "Could not update goal."
        );
      }

      toast.success(
        nextStatus === "ARCHIVED"
          ? "Goal archived."
          : nextStatus === "PAUSED"
            ? "Goal paused."
            : "Goal resumed."
      );

      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not update goal."
      );
    } finally {
      setChangingStatus(false);
    }
  }

  return (
    <Card className="h-full">
      <CardHeader className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Target className="h-5 w-5" />
            </div>

            <div className="min-w-0">
              <CardTitle className="truncate text-base">
                {goal.name}
              </CardTitle>

              <p className="mt-1 text-xs text-muted-foreground">
                {goal.status}
                {goal.targetDate
                  ? ` · Target ${dateInput(goal.targetDate)}`
                  : ""}
              </p>
            </div>
          </div>

          <span className="rounded-full bg-muted px-2 py-1 text-xs font-medium">
            {Math.min(100, percentage).toFixed(0)}%
          </span>
        </div>

        {goal.description && (
          <p className="text-sm text-muted-foreground">
            {goal.description}
          </p>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-xs text-muted-foreground">
              Saved so far
            </p>
            <p className="mt-1 font-semibold text-green-600">
              {money(totalSaved, currency)}
            </p>
          </div>

          <div>
            <p className="text-xs text-muted-foreground">
              Target amount
            </p>
            <p className="mt-1 font-semibold">
              {money(target, currency)}
            </p>
          </div>
        </div>

        <Progress value={Math.min(100, percentage)} />

        <p className="text-xs text-muted-foreground">
          {remaining > 0
            ? `${money(remaining, currency)} remaining`
            : "Target reached"}
          {percentage > 100
            ? ` · ${money(totalSaved - target, currency)} above target`
            : ""}
        </p>

        {goal.recurringContributionAmount && (
          <div className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
            Planned contribution:{" "}
            <strong className="text-foreground">
              {money(
                goal.recurringContributionAmount,
                currency
              )}
            </strong>{" "}
            {goal.contributionFrequency?.toLowerCase()}
            {goal.nextContributionDate
              ? ` · Next ${dateInput(goal.nextContributionDate)}`
              : ""}
          </div>
        )}

        {goal.status === "ACTIVE" && remaining > 0 && (
          <form
            onSubmit={handleContribution}
            className="space-y-3 rounded-lg border p-3"
          >
            <p className="text-sm font-semibold">
              Record contribution
            </p>

            <div className="space-y-1">
              <label className="text-xs font-medium">
                Amount ({currency})
              </label>

              <Input
                type="number"
                min="0.01"
                max="9999999999.99"
                step="0.01"
                value={contributionAmount}
                onChange={(event) =>
                  setContributionAmount(event.target.value)
                }
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">
                Account containing the savings
              </label>

              <select
                value={accountId}
                onChange={(event) => {
                  setAccountId(event.target.value);
                  setTransactionId("");
                }}
                required
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="">Select an account</option>

                {accounts.map((account) => (
                  <option
                    key={account.id}
                    value={account.id}
                  >
                    {account.name} ({account.currency})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium">
                Link an existing transaction (optional)
              </label>

              <select
                value={transactionId}
                onChange={(event) =>
                  setTransactionId(event.target.value)
                }
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                disabled={!accountId}
              >
                <option value="">
                  No linked transaction
                </option>

                {availableTransactions.map((transaction) => (
                  <option
                    key={transaction.id}
                    value={transaction.id}
                  >
                    {dateInput(transaction.date)} ·{" "}
                    {transaction.description ||
                      transaction.category} ·{" "}
                    {money(
                      transaction.amount,
                      transaction.account.currency
                    )}
                  </option>
                ))}
              </select>
            </div>

            <Input
              value={contributionNote}
              onChange={(event) =>
                setContributionNote(event.target.value)
              }
              maxLength={200}
              placeholder="Note (optional)"
            />

            <p className="text-xs leading-relaxed text-muted-foreground">
              This records an allocation of money already
              reflected in your account balance. It does not
              move money or create another transaction.
            </p>

            <Button
              type="submit"
              size="sm"
              className="w-full"
              disabled={
                recording ||
                !contributionAmount ||
                !accountId
              }
            >
              {recording
                ? "Recording..."
                : "Add Contribution"}
            </Button>
          </form>
        )}

        {goal.contributions?.length > 0 && (
          <div className="space-y-2 border-t pt-3">
            <p className="text-xs font-semibold">
              Recent contributions
            </p>

            {goal.contributions.slice(0, 5).map(
              (contribution) => (
                <div
                  key={contribution.id}
                  className="flex items-start justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium">
                      {dateInput(
                        contribution.contributionDate
                      )}
                    </p>

                    <p className="truncate text-muted-foreground">
                      {contribution.note ||
                        contribution.account?.name ||
                        "Savings allocation"}
                    </p>

                    {contribution.transaction && (
                      <p className="truncate text-muted-foreground">
                        Linked:{" "}
                        {contribution.transaction.description ||
                          contribution.transaction.category}
                      </p>
                    )}
                  </div>

                  <span className="shrink-0 font-semibold text-green-600">
                    +{money(contribution.amount, currency)}
                  </span>
                </div>
              )
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t pt-3">
          {goal.status !== "COMPLETED" &&
            goal.status !== "ARCHIVED" && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setEditing((value) => !value)}
                >
                  <Pencil className="mr-1 h-3.5 w-3.5" />
                  {editing ? "Close editor" : "Edit"}
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={changingStatus}
                  onClick={() =>
                    handleStatus(
                      goal.status === "PAUSED"
                        ? "ACTIVE"
                        : "PAUSED"
                    )
                  }
                >
                  {goal.status === "PAUSED" ? (
                    <Play className="mr-1 h-3.5 w-3.5" />
                  ) : (
                    <Pause className="mr-1 h-3.5 w-3.5" />
                  )}

                  {goal.status === "PAUSED"
                    ? "Resume"
                    : "Pause"}
                </Button>
              </>
            )}

          {goal.status !== "ARCHIVED" && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-muted-foreground"
              disabled={changingStatus}
              onClick={() => handleStatus("ARCHIVED")}
            >
              <Archive className="mr-1 h-3.5 w-3.5" />
              Archive
            </Button>
          )}
        </div>

        {editing && (
          <form
            onSubmit={handleUpdate}
            className="space-y-3 rounded-lg border p-3"
          >
            <p className="text-sm font-semibold">
              Edit savings goal
            </p>

            <Input
              value={editName}
              onChange={(event) =>
                setEditName(event.target.value)
              }
              maxLength={100}
              required
              placeholder="Goal name"
            />

            <Input
              value={editDescription}
              onChange={(event) =>
                setEditDescription(event.target.value)
              }
              maxLength={1000}
              placeholder="Description"
            />

            <label className="text-xs font-medium">
              Target amount ({currency})
            </label>

            <Input
              type="number"
              min="0.01"
              max="9999999999.99"
              step="0.01"
              value={editTarget}
              onChange={(event) =>
                setEditTarget(event.target.value)
              }
              required
            />

            <label className="text-xs font-medium">
              Target date
            </label>

            <Input
              type="date"
              value={editTargetDate}
              onChange={(event) =>
                setEditTargetDate(event.target.value)
              }
            />

            <label className="text-xs font-medium">
              Planned recurring amount ({currency})
            </label>

            <Input
              type="number"
              min="0.01"
              max="9999999999.99"
              step="0.01"
              value={editRecurringAmount}
              onChange={(event) =>
                setEditRecurringAmount(event.target.value)
              }
              placeholder="Leave blank to disable"
            />

            <label className="text-xs font-medium">
              Contribution frequency
            </label>

            <select
              value={editFrequency}
              onChange={(event) =>
                setEditFrequency(event.target.value)
              }
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">No recurring plan</option>
              <option value="WEEKLY">Weekly</option>
              <option value="MONTHLY">Monthly</option>
            </select>

            {editFrequency && (
              <>
                <label className="text-xs font-medium">
                  Next planned contribution
                </label>

                <Input
                  type="date"
                  value={editNextDate}
                  onChange={(event) =>
                    setEditNextDate(event.target.value)
                  }
                  required
                />
              </>
            )}

            <div className="flex gap-2">
              <Button
                type="submit"
                size="sm"
                disabled={saving}
              >
                {saving ? "Saving..." : "Save changes"}
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setEditing(false)}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function SavingsGoalsDashboard({
  initialGoals = [],
  accounts = [],
  transactions = [],
  currency = "USD",
}) {
  const router = useRouter();

  const [creating, setCreating] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [recurringAmount, setRecurringAmount] =
    useState("");
  const [frequency, setFrequency] = useState("");
  const [nextDate, setNextDate] = useState("");

  async function handleCreate(event) {
    event.preventDefault();

    if (creating) return;

    setCreating(true);

    try {
      const result = await createSavingsGoal({
        name,
        description,
        targetAmount,
        targetDate: targetDate || null,
        recurringContributionAmount:
          recurringAmount === ""
            ? null
            : recurringAmount,
        contributionFrequency: frequency || null,
        nextContributionDate:
          frequency && nextDate ? nextDate : null,
      });

      if (!result?.success) {
        throw new Error(
          result?.error || "Could not create goal."
        );
      }

      toast.success("Savings goal created.");

      setName("");
      setDescription("");
      setTargetAmount("");
      setTargetDate("");
      setRecurringAmount("");
      setFrequency("");
      setNextDate("");

      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not create savings goal."
      );
    } finally {
      setCreating(false);
    }
  }

  const activeGoals = initialGoals.filter(
    (goal) => goal.status !== "ARCHIVED"
  );

  const archivedCount = initialGoals.filter(
    (goal) => goal.status === "ARCHIVED"
  ).length;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PiggyBank className="h-5 w-5 text-primary" />
            Create a savings goal
          </CardTitle>
        </CardHeader>

        <CardContent>
          <form
            onSubmit={handleCreate}
            className="grid gap-3 sm:grid-cols-2"
          >
            <Input
              value={name}
              onChange={(event) =>
                setName(event.target.value)
              }
              placeholder="Goal name"
              maxLength={100}
              required
            />

            <Input
              value={targetAmount}
              onChange={(event) =>
                setTargetAmount(event.target.value)
              }
              type="number"
              min="0.01"
              max="9999999999.99"
              step="0.01"
              placeholder={`Target amount (${currency})`}
              required
            />

            <Input
              value={description}
              onChange={(event) =>
                setDescription(event.target.value)
              }
              placeholder="Description (optional)"
              maxLength={1000}
            />

            <Input
              type="date"
              value={targetDate}
              onChange={(event) =>
                setTargetDate(event.target.value)
              }
              aria-label="Target date"
            />

            <Input
              value={recurringAmount}
              onChange={(event) =>
                setRecurringAmount(event.target.value)
              }
              type="number"
              min="0.01"
              max="9999999999.99"
              step="0.01"
              placeholder={`Recurring amount (${currency}, optional)`}
            />

            <select
              value={frequency}
              onChange={(event) =>
                setFrequency(event.target.value)
              }
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">No recurring contribution</option>
              <option value="WEEKLY">Weekly</option>
              <option value="MONTHLY">Monthly</option>
            </select>

            {frequency && (
              <Input
                type="date"
                value={nextDate}
                onChange={(event) =>
                  setNextDate(event.target.value)
                }
                required
                aria-label="Next planned contribution date"
              />
            )}

            <div className="sm:col-span-2">
              <Button
                type="submit"
                disabled={
                  creating ||
                  !name.trim() ||
                  !targetAmount ||
                  (frequency &&
                    (!recurringAmount || !nextDate))
                }
              >
                <Plus className="mr-2 h-4 w-4" />
                {creating ? "Creating..." : "Create Goal"}
              </Button>
            </div>
          </form>

          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Recurring plans create reminders only. Contributions
            are recorded manually and do not move money between
            accounts automatically.
          </p>
        </CardContent>
      </Card>

      {activeGoals.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Target className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />

            <p className="font-medium">
              No savings goals yet
            </p>

            <p className="mt-1 text-sm text-muted-foreground">
              Create a goal to start tracking your savings.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {activeGoals.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              accounts={accounts}
              transactions={transactions}
            />
          ))}
        </div>
      )}

      {archivedCount > 0 && (
        <p className="text-xs text-muted-foreground">
          {archivedCount} archived goal
          {archivedCount === 1 ? "" : "s"} are preserved in your
          account history.
        </p>
      )}
    </div>
  );
}
