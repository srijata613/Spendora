/*
  Warnings:

  - A unique constraint covering the columns `[userId,category]` on the table `category_budgets` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "category_budgets_userId_category_key" ON "category_budgets"("userId", "category");

-- CreateIndex
CREATE INDEX "transactions_userId_status_type_date_idx" ON "transactions"("userId", "status", "type", "date");

-- CreateIndex
CREATE INDEX "transactions_isRecurring_status_nextRecurringDate_idx" ON "transactions"("isRecurring", "status", "nextRecurringDate");
