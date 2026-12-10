
import { clerkClient } from "@clerk/nextjs/server";
import { inngest } from "./client";
import { db } from "../prisma";

const BATCH_SIZE = 50;
const LEASE_DURATION_MS = 15 * 60 * 1000;
const INITIAL_RETRY_DELAY_MS = 30 * 1000;
const MAX_RETRY_DELAY_MS = 60 * 60 * 1000;

function isClerkUserNotFound(error) {
  return (
    error?.status === 404 ||
    error?.statusCode === 404 ||
    error?.errors?.some(
      (item) => item?.code === "resource_not_found"
    )
  );
}

function getErrorMessage(error) {
  const message =
    error instanceof Error
      ? error.message
      : String(error || "Unknown Clerk deletion error.");

  return message.slice(0, 1000);
}

export const processAccountDeletionRequests =
  inngest.createFunction(
    {
      id: "process-account-deletion-requests",
      name: "Process Account Deletion Requests",
      triggers: [{ cron: "* * * * *" }],
    },
    async ({ step }) => {
      const now = new Date();

      const requests = await step.run(
        "fetch-pending-account-deletions",
        async () => {
          const records =
            await db.accountDeletionRequest.findMany({
              where: {
                OR: [
                  {
                    status: "PENDING",
                    nextAttemptAt: { lte: now },
                  },
                  {
                    status: "PROCESSING",
                    leaseUntil: { lte: now },
                  },
                ],
              },
              orderBy: {
                createdAt: "asc",
              },
              take: BATCH_SIZE,
              select: {
                id: true,
                clerkUserId: true,
                attempts: true,
              },
            });

          return records;
        }
      );

      let completed = 0;
      let retriesScheduled = 0;
      let skipped = 0;

      for (const request of requests) {
        const result = await step.run(
          `process-account-deletion-${request.id}`,
          async () => {
            const claimTime = new Date();

            const leaseUntil = new Date(
              claimTime.getTime() + LEASE_DURATION_MS
            );

            // Claim the request so another worker cannot process it
            // at the same time. Expired processing leases are recoverable.
            const claim =
              await db.accountDeletionRequest.updateMany({
                where: {
                  id: request.id,
                  OR: [
                    {
                      status: "PENDING",
                      nextAttemptAt: { lte: claimTime },
                    },
                    {
                      status: "PROCESSING",
                      leaseUntil: { lte: claimTime },
                    },
                  ],
                },
                data: {
                  status: "PROCESSING",
                  attempts: { increment: 1 },
                  leaseUntil,
                  lastError: null,
                },
              });

            if (claim.count !== 1) {
              return "skipped";
            }

            try {
              const clerk = await clerkClient();

              try {
                await clerk.users.deleteUser(
                  request.clerkUserId
                );
              } catch (error) {
                // A previously deleted Clerk user is already in
                // the desired final state.
                if (!isClerkUserNotFound(error)) {
                  throw error;
                }
              }

              // Remove the queue record only after Clerk confirms
              // deletion, or reports that the user is already absent.
              await db.accountDeletionRequest.deleteMany({
                where: {
                  id: request.id,
                  status: "PROCESSING",
                  leaseUntil,
                },
              });

              return "completed";
            } catch (error) {
              const attemptNumber = request.attempts + 1;

              const retryDelay = Math.min(
                MAX_RETRY_DELAY_MS,
                INITIAL_RETRY_DELAY_MS *
                  2 ** Math.min(attemptNumber - 1, 7)
              );

              const nextAttemptAt = new Date(
                Date.now() + retryDelay
              );

              // Only the worker holding this lease may schedule
              // the retry. This prevents an expired worker from
              // overwriting a newer worker's claim.
              await db.accountDeletionRequest.updateMany({
                where: {
                  id: request.id,
                  status: "PROCESSING",
                  leaseUntil,
                },
                data: {
                  status: "PENDING",
                  nextAttemptAt,
                  leaseUntil: null,
                  lastError: getErrorMessage(error),
                },
              });

              console.error(
                `Account deletion retry scheduled for request ${request.id}:`,
                error
              );

              return "retry-scheduled";
            }
          }
        );

        if (result === "completed") {
          completed += 1;
        } else if (result === "retry-scheduled") {
          retriesScheduled += 1;
        } else {
          skipped += 1;
        }
      }

      return {
        checked: requests.length,
        completed,
        retriesScheduled,
        skipped,
      };
    }
  );
