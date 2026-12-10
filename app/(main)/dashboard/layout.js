
import { BarLoader } from "react-spinners";
import { Suspense } from "react";

export default function DashboardLayout({ children }) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-primary">
          YOUR FINANCIAL OVERVIEW
        </p>

        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
          Dashboard
        </h1>

        <p className="mt-2 text-sm text-muted-foreground">
          Understand your money, track your activity and stay in control.
        </p>
      </div>

      <Suspense
        fallback={
          <BarLoader
            className="mt-4"
            width="100%"
            color="#9333ea"
          />
        }
      >
        {children}
      </Suspense>
    </div>
  );
}
