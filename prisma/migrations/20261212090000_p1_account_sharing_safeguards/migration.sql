BEGIN;

-- Repair existing membership rows so the account owner is always the
-- authoritative OWNER and every other account member is a MEMBER.
UPDATE "AccountMember" AS membership
SET "role" = CASE
    WHEN membership."userId" = account."userId" THEN 'OWNER'
    ELSE 'MEMBER'
END
FROM "accounts" AS account
WHERE membership."accountId" = account."id";

-- Older accounts may predate AccountMember creation. Backfill the owner row
-- for every account so membership-based account queries behave consistently.
INSERT INTO "AccountMember" (
    "id",
    "accountId",
    "userId",
    "role",
    "createdAt"
)
SELECT
    gen_random_uuid()::text,
    account."id",
    account."userId",
    'OWNER',
    CURRENT_TIMESTAMP
FROM "accounts" AS account
WHERE NOT EXISTS (
    SELECT 1
    FROM "AccountMember" AS membership
    WHERE membership."accountId" = account."id"
      AND membership."userId" = account."userId"
);

-- Each account owner must have exactly one default account whenever they
-- have at least one account. Preserve an existing default where possible;
-- otherwise select the oldest account deterministically.
WITH ranked_accounts AS (
    SELECT
        "id",
        ROW_NUMBER() OVER (
            PARTITION BY "userId"
            ORDER BY "isDefault" DESC, "createdAt" ASC, "id" ASC
        ) AS account_rank
    FROM "accounts"
)
UPDATE "accounts" AS account
SET "isDefault" = (ranked_accounts.account_rank = 1)
FROM ranked_accounts
WHERE ranked_accounts."id" = account."id";

-- Reject unsupported membership roles at the database boundary.
ALTER TABLE "AccountMember"
ADD CONSTRAINT "AccountMember_role_check"
CHECK ("role" IN ('OWNER', 'MEMBER'));

-- Enforce one owner membership row per account. Account.userId remains the
-- source of truth for ownership; this index prevents duplicate OWNER rows.
CREATE UNIQUE INDEX "AccountMember_one_owner_per_account_key"
ON "AccountMember" ("accountId")
WHERE "role" = 'OWNER';

CREATE INDEX "AccountMember_userId_idx"
ON "AccountMember" ("userId");

-- A user can have at most one default account. The partial index intentionally
-- remains SQL-managed because Prisma schema indexes do not model predicates.
CREATE UNIQUE INDEX "accounts_one_default_per_owner_key"
ON "accounts" ("userId")
WHERE "isDefault" = TRUE;

COMMIT;