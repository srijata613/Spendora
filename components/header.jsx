
"use client";

import Link from "next/link";
import Image from "next/image";
import { useUser, UserButton } from "@clerk/nextjs";
import { LayoutDashboard, PenBox } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Header() {
  const { isSignedIn, isLoaded } = useUser();

  return (
    <header className="fixed top-0 z-50 w-full border-b border-blue-100/80 bg-white/85 shadow-sm shadow-blue-950/2 backdrop-blur-xl">
      <nav className="container mx-auto flex items-center justify-between px-4 py-3 sm:px-6">
        <Link
          href="/"
          aria-label="Spendora home"
          className="flex items-center"
        >
          <Image
            src="/logo.png"
            alt="Spendora"
            width={200}
            height={200}
            priority
            className="h-12 w-12 object-contain"
          />
          <span className="ml-2 text-xl font-bold tracking-tight text-[#20295b]">
            Spendora<span className="text-violet-600">.</span>
          </span>
        </Link>

        <div className="hidden items-center gap-8 md:flex">
          <Link
            href="/#features"
            className="text-sm font-medium text-slate-600 transition hover:text-violet-600"
          >
            Features
          </Link>

          <Link
            href="/#how-it-works"
            className="text-sm font-medium text-slate-600 transition hover:text-violet-600"
          >
            How it works
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {!isLoaded ? (
            <div className="h-9 w-24 animate-pulse rounded-lg bg-slate-100" />
          ) : isSignedIn ? (
            <>
              <Link href="/dashboard">
                <Button
                  variant="outline"
                  className="gap-2 border-blue-200 text-blue-700 hover:bg-blue-50 hover:text-violet-700"
                >
                  <LayoutDashboard size={17} />
                  <span className="hidden sm:inline">Dashboard</span>
                </Button>
              </Link>

              <Link href="/transaction/create">
                <Button className="gap-2 bg-linear-to-r from-blue-600 to-violet-600 text-white shadow-md shadow-blue-600/15 transition hover:from-blue-700 hover:to-violet-700">
                  <PenBox size={17} />
                  <span className="hidden sm:inline">Add Transaction</span>
                </Button>
              </Link>

              <UserButton
                appearance={{
                  elements: {
                    avatarBox: "h-10 w-10",
                  },
                }}
              />
            </>
          ) : (
            <>
              <Link href="/sign-in">
                <Button
                  variant="outline"
                  className="border-blue-200 px-4 text-blue-700 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
                >
                  Login
                </Button>
              </Link>

              <Link href="/sign-up">
                <Button className="bg-linear-to-r from-blue-600 to-violet-600 px-4 text-white shadow-md shadow-blue-600/15 transition hover:from-blue-700 hover:to-violet-700">
                  Sign Up
                </Button>
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
