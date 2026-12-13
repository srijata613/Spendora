
BEGIN;

ALTER TABLE "debts"
ADD COLUMN "paymentDueDay" INTEGER;

ALTER TABLE "debts"
ADD CONSTRAINT "debts_paymentDueDay_check"
CHECK (
  "paymentDueDay" IS NULL OR
  ("paymentDueDay" >= 1 AND "paymentDueDay" <= 28)
);

CREATE TABLE "bill_payments" (
  "id" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "note" TEXT,
  "billId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "bill_payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "bill_payments_amount_check" CHECK ("amount" > 0)
);

CREATE INDEX "bill_payments_billId_paidAt_idx"
ON "bill_payments"("billId", "paidAt");

CREATE INDEX "bill_payments_userId_paidAt_idx"
ON "bill_payments"("userId", "paidAt");

ALTER TABLE "bill_payments"
ADD CONSTRAINT "bill_payments_billId_fkey"
FOREIGN KEY ("billId") REFERENCES "Bill"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "bill_payments"
ADD CONSTRAINT "bill_payments_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;


CREATE TABLE "notifications" (
  "id" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "href" TEXT,
  "dedupeKey" TEXT NOT NULL,
  "readAt" TIMESTAMP(3),
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "notifications_userId_dedupeKey_key"
ON "notifications"("userId", "dedupeKey");

CREATE INDEX "notifications_userId_readAt_createdAt_idx"
ON "notifications"("userId", "readAt", "createdAt");

ALTER TABLE "notifications"
ADD CONSTRAINT "notifications_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;


CREATE TABLE "notification_preferences" (
  "id" TEXT NOT NULL,
  "inAppEnabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "budgetAlerts" BOOLEAN NOT NULL DEFAULT TRUE,
  "billReminders" BOOLEAN NOT NULL DEFAULT TRUE,
  "recurringReminders" BOOLEAN NOT NULL DEFAULT TRUE,
  "debtReminders" BOOLEAN NOT NULL DEFAULT TRUE,
  "savingsMilestones" BOOLEAN NOT NULL DEFAULT TRUE,
  "daysAhead" INTEGER NOT NULL DEFAULT 3,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_preferences_daysAhead_check"
    CHECK ("daysAhead" >= 1 AND "daysAhead" <= 14)
);

CREATE UNIQUE INDEX "notification_preferences_userId_key"
ON "notification_preferences"("userId");

ALTER TABLE "notification_preferences"
ADD CONSTRAINT "notification_preferences_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;


CREATE TABLE "savings_goals" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "targetAmount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "targetDate" TIMESTAMP(3),
  "recurringContributionAmount" DECIMAL(12,2),
  "contributionFrequency" TEXT,
  "nextContributionDate" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "savings_goals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "savings_goals_targetAmount_check"
    CHECK ("targetAmount" > 0),
  CONSTRAINT "savings_goals_recurringAmount_check"
    CHECK (
      "recurringContributionAmount" IS NULL OR
      "recurringContributionAmount" > 0
    ),
  CONSTRAINT "savings_goals_status_check"
    CHECK ("status" IN ('ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED')),
  CONSTRAINT "savings_goals_frequency_check"
    CHECK (
      "contributionFrequency" IS NULL OR
      "contributionFrequency" IN ('WEEKLY', 'MONTHLY')
    )
);

CREATE INDEX "savings_goals_userId_status_idx"
ON "savings_goals"("userId", "status");

CREATE INDEX "savings_goals_userId_targetDate_idx"
ON "savings_goals"("userId", "targetDate");

CREATE INDEX "savings_goals_status_nextContributionDate_idx"
ON "savings_goals"("status", "nextContributionDate");

ALTER TABLE "savings_goals"
ADD CONSTRAINT "savings_goals_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;


CREATE TABLE "savings_goal_contributions" (
  "id" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "contributionDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "note" TEXT,
  "goalId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "accountId" TEXT,
  "transactionId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "savings_goal_contributions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "savings_goal_contributions_amount_check"
    CHECK ("amount" > 0)
);

CREATE UNIQUE INDEX "savings_goal_contributions_transactionId_key"
ON "savings_goal_contributions"("transactionId");

CREATE INDEX "savings_goal_contributions_goalId_contributionDate_idx"
ON "savings_goal_contributions"("goalId", "contributionDate");

CREATE INDEX "savings_goal_contributions_userId_contributionDate_idx"
ON "savings_goal_contributions"("userId", "contributionDate");

ALTER TABLE "savings_goal_contributions"
ADD CONSTRAINT "savings_goal_contributions_goalId_fkey"
FOREIGN KEY ("goalId") REFERENCES "savings_goals"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "savings_goal_contributions"
ADD CONSTRAINT "savings_goal_contributions_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "savings_goal_contributions"
ADD CONSTRAINT "savings_goal_contributions_accountId_fkey"
FOREIGN KEY ("accountId") REFERENCES "accounts"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "savings_goal_contributions"
ADD CONSTRAINT "savings_goal_contributions_transactionId_fkey"
FOREIGN KEY ("transactionId") REFERENCES "transactions"("id")
ON DELETE SET NULL ON UPDATE CASCADE;


CREATE TABLE "assets" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT,
  "purchaseValue" DECIMAL(12,2),
  "currentValue" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "acquiredAt" TIMESTAMP(3),
  "lastValuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "assets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "assets_currentValue_check" CHECK ("currentValue" >= 0),
  CONSTRAINT "assets_purchaseValue_check"
    CHECK ("purchaseValue" IS NULL OR "purchaseValue" >= 0)
);

CREATE INDEX "assets_userId_isActive_idx"
ON "assets"("userId", "isActive");

CREATE INDEX "assets_userId_category_idx"
ON "assets"("userId", "category");

ALTER TABLE "assets"
ADD CONSTRAINT "assets_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;


CREATE TABLE "asset_valuations" (
  "id" TEXT NOT NULL,
  "value" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "valuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "note" TEXT,
  "assetId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "asset_valuations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "asset_valuations_value_check" CHECK ("value" >= 0)
);

CREATE INDEX "asset_valuations_assetId_valuedAt_idx"
ON "asset_valuations"("assetId", "valuedAt");

ALTER TABLE "asset_valuations"
ADD CONSTRAINT "asset_valuations_assetId_fkey"
FOREIGN KEY ("assetId") REFERENCES "assets"("id")
ON DELETE CASCADE ON UPDATE CASCADE;


CREATE TABLE "manual_liabilities" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "balance" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "interestRate" DOUBLE PRECISION,
  "dueDate" TIMESTAMP(3),
  "notes" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "manual_liabilities_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "manual_liabilities_balance_check" CHECK ("balance" >= 0)
);

CREATE INDEX "manual_liabilities_userId_isActive_idx"
ON "manual_liabilities"("userId", "isActive");

CREATE INDEX "manual_liabilities_userId_dueDate_idx"
ON "manual_liabilities"("userId", "dueDate");

ALTER TABLE "manual_liabilities"
ADD CONSTRAINT "manual_liabilities_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;


CREATE TABLE "liability_valuations" (
  "id" TEXT NOT NULL,
  "balance" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "valuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "note" TEXT,
  "liabilityId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "liability_valuations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "liability_valuations_balance_check" CHECK ("balance" >= 0)
);

CREATE INDEX "liability_valuations_liabilityId_valuedAt_idx"
ON "liability_valuations"("liabilityId", "valuedAt");

ALTER TABLE "liability_valuations"
ADD CONSTRAINT "liability_valuations_liabilityId_fkey"
FOREIGN KEY ("liabilityId") REFERENCES "manual_liabilities"("id")
ON DELETE CASCADE ON UPDATE CASCADE;


CREATE TABLE "net_worth_snapshots" (
  "id" TEXT NOT NULL,
  "monthStart" DATE NOT NULL,
  "totalAssets" DECIMAL(14,2) NOT NULL,
  "totalLiabilities" DECIMAL(14,2) NOT NULL,
  "netWorth" DECIMAL(14,2) NOT NULL,
  "currency" TEXT NOT NULL,
  "details" JSONB,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "net_worth_snapshots_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "net_worth_snapshots_userId_monthStart_key"
ON "net_worth_snapshots"("userId", "monthStart");

CREATE INDEX "net_worth_snapshots_userId_monthStart_idx"
ON "net_worth_snapshots"("userId", "monthStart");

ALTER TABLE "net_worth_snapshots"
ADD CONSTRAINT "net_worth_snapshots_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
