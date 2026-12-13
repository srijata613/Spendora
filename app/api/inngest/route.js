import { serve } from "inngest/next";
import { inngest } from "@/lib/inngest/client";

import {
  checkBudgetAlerts,
  triggerRecurringTransactions,
  processRecurringTransaction,
  generateMonthlyReport,
  billReminder,
} from "@/lib/inngest/functions";

import {
  generateP2FinancialNotifications,
  snapshotMonthlyNetWorth,
} from "@/lib/inngest/p2-functions";

import {
  processAccountDeletionRequests,
} from "@/lib/inngest/account-deletion";

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    checkBudgetAlerts,
    triggerRecurringTransactions,
    processRecurringTransaction,
    generateMonthlyReport,
    billReminder,
    processAccountDeletionRequests,

    // P2 notification and net-worth workflows
    generateP2FinancialNotifications,
    snapshotMonthlyNetWorth,
  ],
});