-- CreateIndex
CREATE INDEX "debts_userId_paymentDueDay_idx" ON "debts"("userId", "paymentDueDay");