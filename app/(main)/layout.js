
import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { Plus } from "lucide-react";

import AppSidebar from "@/components/app-sidebar";
import AIAssistant from "@/components/ai-assistant";
import { Button } from "@/components/ui/button";

export default async function MainLayout({ children }) {
  await auth.protect();

  return (
    <div className="min-h-screen bg-muted/20">
      <AppSidebar />

      <div className="min-h-screen md:ml-64">
        {/* Desktop workspace header */}
        <header className="hidden h-20 items-center justify-between border-b border-border bg-background/80 px-8 backdrop-blur-xl md:flex">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
              Spendora workspace
            </p>

            <p className="mt-1 text-sm font-medium">
              Your finances, all in one place.
            </p>
          </div>

          {/* Button renders the Link directly, avoiding nested anchors */}
          <Button asChild className="gap-2 rounded-xl">
            <Link href="/transaction/create">
              <Plus className="h-4 w-4" />
              Add transaction
            </Link>
          </Button>
        </header>

        <main className="mx-auto w-full max-w-[1600px] px-4 pb-12 pt-24 sm:px-6 md:px-8 md:pt-8">
          {children}
        </main>
      </div>

      {/* Single global AI Assistant instance */}
      <AIAssistant />
    </div>
  );
}
