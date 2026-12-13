BEGIN;

CREATE TABLE "debt_repayment_plans" (
    "id" TEXT NOT NULL,
    "strategy" TEXT NOT NULL DEFAULT 'AVALANCHE',
    "extraMonthlyPayment" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "debt_repayment_plans_pkey"
        PRIMARY KEY ("id"),

    CONSTRAINT "debt_repayment_plans_strategy_check"
        CHECK ("strategy" IN ('SNOWBALL', 'AVALANCHE')),

    CONSTRAINT "debt_repayment_plans_extra_payment_check"
        CHECK ("extraMonthlyPayment" >= 0)
);

CREATE UNIQUE INDEX "debt_repayment_plans_userId_key"
ON "debt_repayment_plans"("userId");

ALTER TABLE "debt_repayment_plans"
ADD CONSTRAINT "debt_repayment_plans_userId_fkey"
FOREIGN KEY ("userId")
REFERENCES "users"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;


CREATE TABLE "debt_payments" (
    "id" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,
    "debtId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "debt_payments_pkey"
        PRIMARY KEY ("id"),

    CONSTRAINT "debt_payments_amount_check"
        CHECK ("amount" > 0)
);

CREATE INDEX "debt_payments_debtId_paidAt_idx"
ON "debt_payments"("debtId", "paidAt");

CREATE INDEX "debt_payments_userId_paidAt_idx"
ON "debt_payments"("userId", "paidAt");

ALTER TABLE "debt_payments"
ADD CONSTRAINT "debt_payments_debtId_fkey"
FOREIGN KEY ("debtId")
REFERENCES "debts"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

ALTER TABLE "debt_payments"
ADD CONSTRAINT "debt_payments_userId_fkey"
FOREIGN KEY ("userId")
REFERENCES "users"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;


CREATE TABLE "assistant_conversations" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'New conversation',
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assistant_conversations_pkey"
        PRIMARY KEY ("id")
);

CREATE INDEX "assistant_conversations_userId_updatedAt_idx"
ON "assistant_conversations"("userId", "updatedAt");

ALTER TABLE "assistant_conversations"
ADD CONSTRAINT "assistant_conversations_userId_fkey"
FOREIGN KEY ("userId")
REFERENCES "users"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;


CREATE TABLE "assistant_messages" (
    "id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assistant_messages_pkey"
        PRIMARY KEY ("id"),

    CONSTRAINT "assistant_messages_role_check"
        CHECK ("role" IN ('USER', 'ASSISTANT'))
);

CREATE INDEX "assistant_messages_conversationId_createdAt_idx"
ON "assistant_messages"("conversationId", "createdAt");

ALTER TABLE "assistant_messages"
ADD CONSTRAINT "assistant_messages_conversationId_fkey"
FOREIGN KEY ("conversationId")
REFERENCES "assistant_conversations"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

COMMIT;