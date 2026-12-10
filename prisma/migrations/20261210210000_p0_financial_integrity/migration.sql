BEGIN;
-- Establish a reporting currency for each user.
ALTER TABLE "users"
ADD COLUMN "baseCurrency" TEXT NOT NULL DEFAULT 'USD';

-- Prefer the user's default account currency; otherwise use
-- their oldest account currency.
UPDATE "users" AS u
SET "baseCurrency" = COALESCE(
  (
    SELECT a."currency"
    FROM "accounts" AS a
    WHERE a."userId" = u."id"
    ORDER BY a."isDefault" DESC, a."createdAt" ASC
    LIMIT 1
  ),
  'USD'
);

-- Store the currency used for financial targets.
ALTER TABLE "budgets"
ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'USD';

UPDATE "budgets" AS b
SET "currency" = u."baseCurrency"
FROM "users" AS u
WHERE b."userId" = u."id";

ALTER TABLE "category_budgets"
ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'USD';

UPDATE "category_budgets" AS cb
SET "currency" = u."baseCurrency"
FROM "users" AS u
WHERE cb."userId" = u."id";

ALTER TABLE "debts"
ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'USD';

UPDATE "debts" AS d
SET "currency" = u."baseCurrency"
FROM "users" AS u
WHERE d."userId" = u."id";

-- Bills are financial records, so use a fixed-precision amount.
ALTER TABLE "Bill"
ALTER COLUMN "amount" TYPE DECIMAL(12,2)
USING ROUND("amount"::numeric, 2);

ALTER TABLE "Bill"
ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'USD',
ADD COLUMN "status" TEXT NOT NULL DEFAULT 'PENDING',
ADD COLUMN "lastPaidAt" TIMESTAMP(3),
ADD COLUMN "lastReminderSentAt" TIMESTAMP(3);

UPDATE "Bill" AS b
SET "currency" = u."baseCurrency"
FROM "users" AS u
WHERE b."userId" = u."id";

-- Allow bills to be deleted when their owning user is deleted.
ALTER TABLE "Bill"
DROP CONSTRAINT "Bill_userId_fkey";

ALTER TABLE "Bill"
ADD CONSTRAINT "Bill_userId_fkey"
FOREIGN KEY ("userId")
REFERENCES "users"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

CREATE INDEX "Bill_userId_dueDate_status_isActive_idx"
ON "Bill"("userId", "dueDate", "status", "isActive");

COMMIT;
