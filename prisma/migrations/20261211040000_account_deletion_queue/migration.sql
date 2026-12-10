
BEGIN;

CREATE TABLE "account_deletion_requests" (
    "id" TEXT NOT NULL,
    "clerkUserId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leaseUntil" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_deletion_requests_pkey"
        PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "account_deletion_requests_clerkUserId_key"
ON "account_deletion_requests"("clerkUserId");

CREATE INDEX "account_deletion_requests_status_nextAttemptAt_idx"
ON "account_deletion_requests"("status", "nextAttemptAt");

CREATE INDEX "account_deletion_requests_status_leaseUntil_idx"
ON "account_deletion_requests"("status", "leaseUntil");

COMMIT;
