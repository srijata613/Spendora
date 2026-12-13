
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  createAsset,
  updateAssetValuation,
  updateAssetDetails,
  archiveAsset,
  createManualLiability,
  updateManualLiabilityBalance,
  archiveManualLiability,
} from "@/actions/net-worth";
import { formatCurrency } from "@/lib/currency-format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AreaChart,
  Area,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Plus,
  TrendingUp,
  TrendingDown,
  Wallet,
  Building2,
  Pencil,
  Archive,
} from "lucide-react";

const assetCategories = [
  ["STOCKS", "Stocks and securities"],
  ["MUTUAL_FUNDS", "Mutual funds"],
  ["INVESTMENTS", "Other investments"],
  ["REAL_ESTATE", "Real estate"],
  ["VEHICLE", "Vehicles"],
  ["GOLD", "Gold"],
  ["VALUABLES", "Valuables"],
  ["OTHER", "Other non-cash assets"],
];

const liabilityCategories = [
  ["MORTGAGE", "Mortgage"],
  ["VEHICLE_LOAN", "Vehicle loan"],
  ["TAX", "Tax or government liability"],
  ["OTHER", "Other liability"],
];

const currencies = ["INR", "USD", "EUR", "GBP"];

function money(value, currency) {
  return formatCurrency(Number(value || 0), currency);
}

function monthLabel(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("en-IN", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

function AssetCard({ asset }) {
  const router = useRouter();

  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(
    String(asset.currentValue)
  );
  const [name, setName] = useState(asset.name);
  const [category, setCategory] = useState(
    asset.category
  );
  const [description, setDescription] = useState(
    asset.description || ""
  );
  const [note, setNote] = useState("");

  const [saving, setSaving] = useState(false);

  async function handleSave(event) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);

    try {
      await updateAssetDetails(asset.id, {
        name,
        category,
        description,
      });

      await updateAssetValuation(
        asset.id,
        value,
        note || "Updated valuation"
      );

      toast.success("Asset and valuation updated.");
      setEditing(false);
      setNote("");
      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not update asset."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive() {
    const confirmed = window.confirm(
      `Archive ${asset.name}? Its valuation history will be preserved.`
    );

    if (!confirmed) return;

    try {
      await archiveAsset(asset.id);
      toast.success("Asset archived.");
      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not archive asset."
      );
    }
  }

  return (
    <div className="space-y-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{asset.name}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {asset.category.replaceAll("_", " ")}
          </p>
        </div>

        <p className="shrink-0 font-semibold">
          {money(asset.currentValue, asset.currency)}
        </p>
      </div>

      {asset.purchaseValue !== null && (
        <p className="text-xs text-muted-foreground">
          Purchase value:{" "}
          {money(asset.purchaseValue, asset.currency)}
        </p>
      )}

      {asset.valuations?.length > 0 && (
        <div className="space-y-1 border-t pt-2">
          <p className="text-xs font-medium text-muted-foreground">
            Recent valuations
          </p>

          {asset.valuations.slice(0, 3).map((valuation) => (
            <div
              key={valuation.id}
              className="flex justify-between gap-2 text-xs"
            >
              <span className="text-muted-foreground">
                {new Date(
                  valuation.valuedAt
                ).toISOString().slice(0, 10)}
                {valuation.note
                  ? ` · ${valuation.note}`
                  : ""}
              </span>

              <span>
                {money(
                  valuation.value,
                  valuation.currency
                )}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-2 border-t pt-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setEditing((current) => !current)}
        >
          <Pencil className="mr-1 h-3.5 w-3.5" />
          {editing ? "Close" : "Edit / Revalue"}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={handleArchive}
        >
          <Archive className="mr-1 h-3.5 w-3.5" />
          Archive
        </Button>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="space-y-2 rounded-lg bg-muted/40 p-3"
        >
          <Input
            value={name}
            onChange={(event) =>
              setName(event.target.value)
            }
            maxLength={100}
            placeholder="Asset name"
            required
          />

          <select
            value={category}
            onChange={(event) =>
              setCategory(event.target.value)
            }
            className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
          >
            {assetCategories.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <Input
            value={description}
            onChange={(event) =>
              setDescription(event.target.value)
            }
            maxLength={1000}
            placeholder="Description"
          />

          <label className="text-xs font-medium">
            New current value ({asset.currency})
          </label>

          <Input
            type="number"
            min="0"
            max="9999999999.99"
            step="0.01"
            value={value}
            onChange={(event) =>
              setValue(event.target.value)
            }
            required
          />

          <Input
            value={note}
            onChange={(event) =>
              setNote(event.target.value)
            }
            maxLength={200}
            placeholder="Valuation note (optional)"
          />

          <Button
            type="submit"
            size="sm"
            disabled={saving || !name.trim()}
          >
            {saving ? "Saving..." : "Save valuation"}
          </Button>
        </form>
      )}
    </div>
  );
}

function LiabilityCard({ liability }) {
  const router = useRouter();

  const [editing, setEditing] = useState(false);
  const [balance, setBalance] = useState(
    String(liability.balance)
  );
  const [note, setNote] = useState("");

  const [saving, setSaving] = useState(false);

  async function handleSave(event) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);

    try {
      await updateManualLiabilityBalance(
        liability.id,
        balance,
        note
      );

      toast.success("Liability balance updated.");
      setEditing(false);
      setNote("");
      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not update liability."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive() {
    const confirmed = window.confirm(
      `Archive ${liability.name}? Its history will be preserved.`
    );

    if (!confirmed) return;

    try {
      await archiveManualLiability(liability.id);
      toast.success("Liability archived.");
      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not archive liability."
      );
    }
  }

  return (
    <div className="space-y-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{liability.name}</p>

          <p className="mt-1 text-xs text-muted-foreground">
            {liability.category.replaceAll("_", " ")}
          </p>
        </div>

        <p className="shrink-0 font-semibold text-red-500">
          {money(liability.balance, liability.currency)}
        </p>
      </div>

      {liability.dueDate && (
        <p className="text-xs text-muted-foreground">
          Due date:{" "}
          {new Date(liability.dueDate)
            .toISOString()
            .slice(0, 10)}
        </p>
      )}

      {liability.valuations?.length > 0 && (
        <div className="space-y-1 border-t pt-2">
          <p className="text-xs font-medium text-muted-foreground">
            Balance history
          </p>

          {liability.valuations.slice(0, 3).map((item) => (
            <div
              key={item.id}
              className="flex justify-between gap-2 text-xs"
            >
              <span className="text-muted-foreground">
                {new Date(item.valuedAt)
                  .toISOString()
                  .slice(0, 10)}
              </span>

              <span>
                {money(item.balance, item.currency)}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="flex gap-2 border-t pt-3">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setEditing((current) => !current)}
        >
          <Pencil className="mr-1 h-3.5 w-3.5" />
          {editing ? "Close" : "Update balance"}
        </Button>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={handleArchive}
        >
          <Archive className="mr-1 h-3.5 w-3.5" />
          Archive
        </Button>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="space-y-2 rounded-lg bg-muted/40 p-3"
        >
          <label className="text-xs font-medium">
            Current balance ({liability.currency})
          </label>

          <Input
            type="number"
            min="0"
            max="9999999999.99"
            step="0.01"
            value={balance}
            onChange={(event) =>
              setBalance(event.target.value)
            }
            required
          />

          <Input
            value={note}
            onChange={(event) =>
              setNote(event.target.value)
            }
            maxLength={200}
            placeholder="Update note (optional)"
          />

          <Button
            type="submit"
            size="sm"
            disabled={saving}
          >
            {saving ? "Saving..." : "Save balance"}
          </Button>
        </form>
      )}
    </div>
  );
}

export default function NetWorthDashboard({
  initialData,
}) {
  const router = useRouter();

  const {
    overview,
    conversionAvailable,
    conversionError,
    currency,
    accounts,
    assets,
    debts,
    manualLiabilities,
    snapshots,
  } = initialData;

  const [assetName, setAssetName] = useState("");
  const [assetCategory, setAssetCategory] =
    useState("INVESTMENTS");
  const [assetDescription, setAssetDescription] =
    useState("");
  const [assetPurchaseValue, setAssetPurchaseValue] =
    useState("");
  const [assetCurrentValue, setAssetCurrentValue] =
    useState("");
  const [assetCurrency, setAssetCurrency] =
    useState(currency);
  const [assetAcquiredAt, setAssetAcquiredAt] =
    useState("");

  const [liabilityName, setLiabilityName] = useState("");
  const [liabilityCategory, setLiabilityCategory] =
    useState("OTHER");
  const [liabilityBalance, setLiabilityBalance] =
    useState("");
  const [liabilityCurrency, setLiabilityCurrency] =
    useState(currency);
  const [liabilityInterestRate, setLiabilityInterestRate] =
    useState("");
  const [liabilityDueDate, setLiabilityDueDate] =
    useState("");
  const [liabilityNotes, setLiabilityNotes] =
    useState("");

  const [savingAsset, setSavingAsset] = useState(false);
  const [savingLiability, setSavingLiability] =
    useState(false);

  async function handleCreateAsset(event) {
    event.preventDefault();

    if (savingAsset) return;

    setSavingAsset(true);

    try {
      const result = await createAsset({
        name: assetName,
        category: assetCategory,
        description: assetDescription || null,
        purchaseValue:
          assetPurchaseValue === ""
            ? null
            : assetPurchaseValue,
        currentValue: assetCurrentValue,
        currency: assetCurrency,
        acquiredAt: assetAcquiredAt || null,
      });

      if (!result?.success) {
        throw new Error(
          result?.error || "Could not create asset."
        );
      }

      toast.success("Asset added.");

      setAssetName("");
      setAssetDescription("");
      setAssetPurchaseValue("");
      setAssetCurrentValue("");
      setAssetAcquiredAt("");

      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not add asset."
      );
    } finally {
      setSavingAsset(false);
    }
  }

  async function handleCreateLiability(event) {
    event.preventDefault();

    if (savingLiability) return;

    setSavingLiability(true);

    try {
      const result = await createManualLiability({
        name: liabilityName,
        category: liabilityCategory,
        balance: liabilityBalance,
        currency: liabilityCurrency,
        interestRate:
          liabilityInterestRate === ""
            ? null
            : liabilityInterestRate,
        dueDate: liabilityDueDate || null,
        notes: liabilityNotes || null,
      });

      if (!result?.success) {
        throw new Error(
          result?.error || "Could not create liability."
        );
      }

      toast.success("Liability added.");

      setLiabilityName("");
      setLiabilityBalance("");
      setLiabilityInterestRate("");
      setLiabilityDueDate("");
      setLiabilityNotes("");

      router.refresh();
    } catch (error) {
      toast.error(
        error.message || "Could not add liability."
      );
    } finally {
      setSavingLiability(false);
    }
  }

  const chartData = snapshots.map((snapshot) => ({
    month: monthLabel(snapshot.monthStart),
    netWorth: snapshot.netWorth,
  }));

  return (
    <div className="space-y-6">
      {!conversionAvailable && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          {conversionError}
          Original-currency records remain available below.
        </div>
      )}

      {conversionAvailable && overview && (
        <>
          {overview.rateDate && (
            <p className="text-xs text-muted-foreground">
              Cross-currency totals use reference rates dated{" "}
              {overview.rateDate}. Valuations are not
              historical exchange-rate conversions.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <SummaryCard
              title="Total assets"
              value={overview.totalAssets}
              currency={currency}
              icon={TrendingUp}
            />

            <SummaryCard
              title="Total liabilities"
              value={overview.totalLiabilities}
              currency={currency}
              icon={TrendingDown}
            />

            <SummaryCard
              title="Net worth"
              value={overview.netWorth}
              currency={currency}
              icon={Wallet}
              strong
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Net worth history</CardTitle>
            </CardHeader>

            <CardContent>
              {chartData.length < 2 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  Monthly history will appear as snapshots
                  are recorded over time. There is currently
                  {chartData.length === 1
                    ? " one snapshot."
                    : " no history yet."}
                </p>
              ) : (
                <div className="h-75">
                  <ResponsiveContainer
                    width="100%"
                    height="100%"
                  >
                    <AreaChart data={chartData}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                      />

                      <XAxis dataKey="month" />

                      <YAxis />

                      <Tooltip
                        formatter={(value) =>
                          money(value, currency)
                        }
                      />

                      <Area
                        type="monotone"
                        dataKey="netWorth"
                        stroke="#7c3aed"
                        fill="#7c3aed"
                        fillOpacity={0.12}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}

              <p className="mt-3 text-xs text-muted-foreground">
                Snapshots are stored monthly. Historical
                values are only available from the month
                tracking begins.
              </p>
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <BreakdownCard
              title="Assets"
              currency={currency}
              rows={[
                {
                  label: "Owned bank accounts",
                  value: overview.accountAssets,
                },
                {
                  label: "Non-cash assets",
                  value: overview.nonCashAssets,
                },
              ]}
            />

            <BreakdownCard
              title="Liabilities"
              currency={currency}
              rows={[
                {
                  label: "Existing Debt Planner",
                  value: overview.existingDebtTotal,
                },
                {
                  label: "Manual liabilities",
                  value: overview.manualLiabilityTotal,
                },
                {
                  label: "Account overdrafts",
                  value: overview.accountOverdrafts,
                },
              ]}
            />
          </div>
        </>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5" />
            Add a non-cash asset
          </CardTitle>
        </CardHeader>

        <CardContent>
          <form
            onSubmit={handleCreateAsset}
            className="grid gap-3 sm:grid-cols-2"
          >
            <Input
              value={assetName}
              onChange={(event) =>
                setAssetName(event.target.value)
              }
              placeholder="Asset name"
              maxLength={100}
              required
            />

            <select
              value={assetCategory}
              onChange={(event) =>
                setAssetCategory(event.target.value)
              }
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              {assetCategories.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>

            <Input
              value={assetPurchaseValue}
              onChange={(event) =>
                setAssetPurchaseValue(event.target.value)
              }
              type="number"
              min="0"
              max="9999999999.99"
              step="0.01"
              placeholder="Purchase value (optional)"
            />

            <Input
              value={assetCurrentValue}
              onChange={(event) =>
                setAssetCurrentValue(event.target.value)
              }
              type="number"
              min="0"
              max="9999999999.99"
              step="0.01"
              placeholder="Current value"
              required
            />

            <select
              value={assetCurrency}
              onChange={(event) =>
                setAssetCurrency(event.target.value)
              }
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>

            <Input
              type="date"
              value={assetAcquiredAt}
              onChange={(event) =>
                setAssetAcquiredAt(event.target.value)
              }
              aria-label="Acquired date"
            />

            <Input
              value={assetDescription}
              onChange={(event) =>
                setAssetDescription(event.target.value)
              }
              maxLength={1000}
              placeholder="Description (optional)"
              className="sm:col-span-2"
            />

            <div className="sm:col-span-2">
              <Button
                type="submit"
                disabled={
                  savingAsset ||
                  !assetName.trim() ||
                  assetCurrentValue === ""
                }
              >
                <Plus className="mr-2 h-4 w-4" />
                {savingAsset ? "Adding..." : "Add Asset"}
              </Button>
            </div>
          </form>

          <p className="mt-3 text-xs text-muted-foreground">
            Cash and bank accounts are already counted from
            your Spendora accounts. Do not add them here again.
          </p>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">
            Your assets
          </h2>

          <p className="text-sm text-muted-foreground">
            Manually tracked non-cash assets and valuation history.
          </p>
        </div>

        {assets.length === 0 ? (
          <EmptyState text="No non-cash assets added yet." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {assets.map((asset) => (
              <AssetCard
                key={asset.id}
                asset={asset}
              />
            ))}
          </div>
        )}
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Add a manual liability</CardTitle>
        </CardHeader>

        <CardContent>
          <form
            onSubmit={handleCreateLiability}
            className="grid gap-3 sm:grid-cols-2"
          >
            <Input
              value={liabilityName}
              onChange={(event) =>
                setLiabilityName(event.target.value)
              }
              maxLength={100}
              placeholder="Liability name"
              required
            />

            <select
              value={liabilityCategory}
              onChange={(event) =>
                setLiabilityCategory(event.target.value)
              }
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              {liabilityCategories.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>

            <Input
              value={liabilityBalance}
              onChange={(event) =>
                setLiabilityBalance(event.target.value)
              }
              type="number"
              min="0"
              max="9999999999.99"
              step="0.01"
              placeholder="Outstanding balance"
              required
            />

            <select
              value={liabilityCurrency}
              onChange={(event) =>
                setLiabilityCurrency(event.target.value)
              }
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>

            <Input
              value={liabilityInterestRate}
              onChange={(event) =>
                setLiabilityInterestRate(event.target.value)
              }
              type="number"
              min="0"
              max="1000"
              step="0.01"
              placeholder="Interest rate % (optional)"
            />

            <Input
              value={liabilityDueDate}
              onChange={(event) =>
                setLiabilityDueDate(event.target.value)
              }
              type="date"
              aria-label="Liability due date"
            />

            <Input
              value={liabilityNotes}
              onChange={(event) =>
                setLiabilityNotes(event.target.value)
              }
              maxLength={1000}
              placeholder="Notes (optional)"
              className="sm:col-span-2"
            />

            <div className="sm:col-span-2">
              <Button
                type="submit"
                disabled={
                  savingLiability ||
                  !liabilityName.trim() ||
                  liabilityBalance === ""
                }
              >
                <Plus className="mr-2 h-4 w-4" />
                {savingLiability
                  ? "Adding..."
                  : "Add Liability"}
              </Button>
            </div>
          </form>

          <p className="mt-3 text-xs text-muted-foreground">
            Do not enter a loan or credit card here if it is
            already recorded in your Debt Planner. Those debts
            are included automatically.
          </p>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">
            Manual liabilities
          </h2>
        </div>

        {manualLiabilities.length === 0 ? (
          <EmptyState text="No additional liabilities recorded." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {manualLiabilities.map((liability) => (
              <LiabilityCard
                key={liability.id}
                liability={liability}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          Debt Planner liabilities
        </h2>

        {debts.length === 0 ? (
          <EmptyState text="No debts recorded in your Debt Planner." />
        ) : (
          <Card>
            <CardContent className="space-y-3 pt-4">
              {debts.map((debt) => (
                <div
                  key={debt.id}
                  className="flex flex-wrap justify-between gap-2 border-b pb-3 last:border-0 last:pb-0"
                >
                  <div>
                    <p className="font-medium">
                      {debt.name}
                    </p>

                    <p className="text-xs text-muted-foreground">
                      {debt.interestRate}% APR
                    </p>
                  </div>

                  <p className="font-semibold text-red-500">
                    {money(debt.balance, debt.currency)}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          Owned account balances
        </h2>

        <Card>
          <CardContent className="space-y-3 pt-4">
            {accounts.map((account) => (
              <div
                key={account.id}
                className="flex flex-wrap justify-between gap-2 border-b pb-3 last:border-0 last:pb-0"
              >
                <p className="font-medium">
                  {account.name}
                </p>

                <p
                  className={
                    account.balance < 0
                      ? "font-semibold text-red-500"
                      : "font-semibold"
                  }
                >
                  {money(account.balance, account.currency)}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function SummaryCard({
  title,
  value,
  currency,
  icon: Icon,
  strong = false,
}) {
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Icon className="h-4 w-4" />
          <p className="text-sm">{title}</p>
        </div>

        <p
          className={`mt-3 text-xl font-semibold ${
            strong ? "text-primary" : ""
          }`}
        >
          {money(value, currency)}
        </p>
      </CardContent>
    </Card>
  );
}

function BreakdownCard({ title, currency, rows }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          {title}
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-3">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex justify-between gap-3 text-sm"
          >
            <span className="text-muted-foreground">
              {row.label}
            </span>

            <span className="font-semibold">
              {money(row.value, currency)}
            </span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function EmptyState({ text }) {
  return (
    <Card>
      <CardContent className="py-8 text-center text-sm text-muted-foreground">
        {text}
      </CardContent>
    </Card>
  );
}
