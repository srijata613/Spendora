import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";

const benefits = [
  "Organize your accounts and transactions",
  "Understand your spending patterns",
  "Manage budgets and upcoming payments",
];

export default function AuthLayout({ children }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-linear-to-br from-[#f7faff] via-white to-[#f5f1ff]">
      {/* BACKGROUND DECORATION */}
      <div className="pointer-events-none absolute -left-40 top-20 h-96 w-96 rounded-full bg-blue-200/30 blur-[100px]" />
      <div className="pointer-events-none absolute -right-40 bottom-0 h-96 w-96 rounded-full bg-violet-200/30 blur-[110px]" />

      {/* HEADER */}
      <header className="relative z-10 border-b border-blue-100/70 bg-white/75 backdrop-blur-xl">
        <div className="mx-auto flex h-19 max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link href="/" aria-label="Spendora home">
            <Image
              src="/logo.png"
              alt="Spendora"
              width={120}
              height={120}
              priority
              className="h-16 w-16 object-contain"
            />
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-blue-100 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 shadow-sm transition hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700"
          >
            <ArrowLeft size={15} />
            Back to home
          </Link>
        </div>
      </header>

      {/* MAIN */}
      <main className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 items-center gap-12 px-5 py-12 sm:px-8 lg:grid-cols-[1fr_480px] lg:gap-20 lg:py-16">
        {/* LEFT SIDE */}
        <section className="hidden lg:block">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-4 py-2 text-sm font-medium text-violet-700">
            <Sparkles size={15} />
            Welcome to Spendora
          </div>

          <h1 className="gradient-title mt-8 max-w-2xl text-5xl leading-[1.12] xl:text-6xl">
            Your money deserves a clearer picture.
          </h1>

          <p className="mt-6 max-w-lg text-base leading-8 text-slate-600">
            Bring your accounts, transactions, budgets, and financial
            activity together in one place. Spend less time organizing
            numbers and more time understanding your money.
          </p>

          <div className="mt-10 space-y-5">
            {benefits.map((benefit) => (
              <div
                key={benefit}
                className="flex items-center gap-3 text-sm font-medium text-slate-700"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-linear-to-br from-blue-100 to-violet-100 text-violet-700">
                  <Check size={15} />
                </span>
                {benefit}
              </div>
            ))}
          </div>

          {/* DECORATIVE FINANCE CARD */}
          <div className="mt-14 max-w-md rounded-3xl border border-blue-100 bg-white/80 p-6 shadow-xl shadow-blue-900/4 backdrop-blur-xl">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-linear-to-br from-blue-100 to-violet-100 text-violet-700">
                <TrendingUp size={21} />
              </div>

              <div>
                <p className="font-semibold text-[#20295b]">
                  Financial clarity starts here
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Your finances, better organized.
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-blue-50 p-4">
                <p className="text-xs text-slate-500">Accounts</p>
                <p className="mt-2 text-lg font-bold text-blue-700">
                  Organized
                </p>
              </div>

              <div className="rounded-2xl bg-violet-50 p-4">
                <p className="text-xs text-slate-500">Transactions</p>
                <p className="mt-2 text-lg font-bold text-violet-700">
                  Tracked
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck size={15} className="text-blue-600" />
              Your personal financial workspace
            </div>
          </div>
        </section>

        {/* AUTH FORM */}
        <section className="mx-auto w-full max-w-115">
          <div className="mb-7 text-center lg:hidden">
            <Image
              src="/logo.png"
              alt="Spendora"
              width={120}
              height={120}
              className="mx-auto h-20 w-20 object-contain"
            />

            <h1 className="gradient-title mt-2 text-3xl">
              Welcome to Spendora
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Your finances, in better focus.
            </p>
          </div>

          <div className="rounded-[28px] border border-blue-100/80 bg-white/95 p-5 shadow-2xl shadow-blue-900/[0.07] backdrop-blur-xl sm:p-8">
            {children}
          </div>

          <p className="mt-6 text-center text-xs leading-6 text-slate-500">
            Your financial workspace, all in one place.
          </p>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="relative z-10 border-t border-blue-100/70 bg-white/60 px-5 py-5">
        <p className="text-center text-xs text-slate-500">
          © {new Date().getFullYear()} Spendora. All rights reserved.
        </p>
      </footer>
    </div>
  );
}