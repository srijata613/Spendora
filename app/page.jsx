import Image from "next/image";
import Link from "next/link";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

import {
  featuresData,
  howItWorksData,
} from "@/data/landing";

import Header from "@/components/header";
import HeroSection from "@/components/hero";

import { ArrowRight, Sparkles } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen overflow-hidden bg-white text-slate-900">
      <Header />

      <main className="pt-19">
        {/* HERO */}
        <HeroSection />

        {/* INTRODUCTION */}
        <section className="border-y border-blue-100 bg-linear-to-r from-blue-50/80 via-white to-violet-50/70 px-4 py-12">
          <div className="container mx-auto grid max-w-6xl gap-8 text-center md:grid-cols-3 md:gap-6">
            {[
              {
                title: "Manage accounts",
                description:
                  "Keep multiple financial accounts organized in one place.",
              },
              {
                title: "Track transactions",
                description:
                  "Keep a clearer record of your income and everyday expenses.",
              },
              {
                title: "Understand your money",
                description:
                  "Use budgets and financial insights to make informed decisions.",
              },
            ].map((item) => (
              <div key={item.title} className="px-4">
                <h3 className="text-lg font-semibold text-[#20295b]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* FEATURES */}
        <section id="features" className="scroll-mt-24 px-4 py-24">
          <div className="container mx-auto">
            <div className="mx-auto mb-14 max-w-2xl text-center">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-4 py-2 text-sm font-medium text-violet-700">
                <Sparkles size={15} />
                Everything in one place
              </div>

              <h2 className="text-3xl font-extrabold tracking-tight text-[#20295b] sm:text-4xl">
                Powerful Features for Smarter Finance
              </h2>

              <p className="mt-4 leading-7 text-slate-600">
                Make everyday financial management simpler with tools
                designed to help you stay organized and informed.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
              {featuresData.map((feature, index) => (
                <Card
                  key={index}
                  className="group rounded-2xl border border-blue-100 bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-2 hover:border-violet-200 hover:shadow-xl hover:shadow-blue-900/5"
                >
                  <CardContent className="space-y-4 pt-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-linear-to-br from-blue-50 to-violet-100 transition group-hover:from-blue-100 group-hover:to-violet-200">
                      {feature.icon}
                    </div>

                    <h3 className="text-xl font-bold text-[#20295b]">
                      {feature.title}
                    </h3>

                    <p className="text-sm leading-7 text-slate-600">
                      {feature.description}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section
          id="how-it-works"
          className="scroll-mt-24 bg-linear-to-br from-blue-50 via-white to-violet-50 py-24"
        >
          <div className="container mx-auto px-4">
            <div className="mx-auto mb-16 max-w-2xl text-center">
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-600">
                Getting started
              </p>

              <h2 className="mt-4 text-3xl font-extrabold text-[#20295b] sm:text-4xl">
                How Spendora Works
              </h2>

              <p className="mt-4 leading-7 text-slate-600">
                Get started with your financial workspace in three simple
                steps.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
              {howItWorksData.map((step, index) => (
                <div key={index} className="px-5 text-center">
                  <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl border border-blue-100 bg-white shadow-lg shadow-blue-900/5">
                    {step.icon}
                  </div>

                  <h3 className="text-xl font-bold text-[#20295b]">
                    {step.title}
                  </h3>

                  <p className="mx-auto mt-3 max-w-sm text-sm leading-7 text-slate-600">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="px-4 pb-24">
          <div className="container mx-auto overflow-hidden rounded-4xl bg-linear-to-br from-blue-700 via-blue-600 to-violet-700 px-6 py-20 text-center shadow-2xl shadow-blue-700/20 sm:px-12">
            <div className="mx-auto max-w-3xl">
              <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/20 bg-white/10 text-white">
                <Sparkles size={25} />
              </div>

              <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
                Ready to Take Control of Your Finances?
              </h2>

              <p className="mx-auto mb-9 mt-5 max-w-xl text-base leading-7 text-blue-100">
                Bring your accounts, transactions, and budgets together.
                Start building a clearer picture of your finances with
                Spendora.
              </p>

              <Link href="/sign-up">
                <Button
                  size="lg"
                  className="rounded-xl bg-white px-8 py-6 font-bold text-blue-700 shadow-lg transition hover:-translate-y-0.5 hover:bg-blue-50 hover:text-violet-700"
                >
                  Get Started
                  <ArrowRight className="ml-2" size={18} />
                </Button>
              </Link>

              <p className="mt-6 text-sm text-blue-100">
                Already have an account?{" "}
                <Link
                  href="/sign-in"
                  className="font-bold text-white underline underline-offset-4 hover:text-blue-200"
                >
                  Login
                </Link>
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-blue-100 bg-[#151d49] px-4 py-10 text-white">
        <div className="container mx-auto flex flex-col items-center justify-between gap-5 sm:flex-row">
          <div className="flex items-center gap-3">
            <Image
              src="/logo.png"
              alt="Spendora"
              width={40}
              height={40}
              className="h-10 w-10 rounded-lg object-contain"
            />

            <span className="text-lg font-bold">
              Spendora<span className="text-violet-300">.</span>
            </span>
          </div>

          <p className="text-center text-sm text-blue-100/70">
            © {new Date().getFullYear()} Spendora. All rights reserved.
          </p>

          <div className="flex items-center gap-5 text-sm text-blue-100">
            <Link href="/sign-in" className="transition hover:text-white">
              Login
            </Link>
            <Link href="/sign-up" className="transition hover:text-white">
              Sign Up
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}