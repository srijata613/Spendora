
"use client";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function FinancialHealthCard({ score }) {
  const validScore =
    score !== null &&
    score !== undefined &&
    Number.isFinite(Number(score));

  const numericScore = validScore ? Number(score) : null;

  const color = !validScore
    ? "text-muted-foreground"
    : numericScore >= 80
      ? "text-green-500"
      : numericScore >= 60
        ? "text-yellow-500"
        : "text-red-500";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Financial Health</CardTitle>
      </CardHeader>

      <CardContent className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            Overall financial score
          </p>

          {!validScore && (
            <p className="mt-1 text-xs text-muted-foreground">
              Your score is temporarily unavailable because required
              financial data could not be verified.
            </p>
          )}
        </div>

        <div className={`text-3xl font-bold ${color}`}>
          {validScore ? `${numericScore}/100` : "—"}
        </div>
      </CardContent>
    </Card>
  );
}
