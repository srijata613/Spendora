"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef } from "react";
import { ArrowRight, LogIn } from "lucide-react";

export default function HeroSection() {
  const imageRef = useRef(null);

  useEffect(() => {
    const element = imageRef.current;
    if (!element) return;

    const handleScroll = () => {
      if (window.scrollY > 100) {
        element.classList.add("scrolled");
      } else {
        element.classList.remove("scrolled");
      }
    };

    const handleMouseMove = (event) => {
      if (window.innerWidth < 768) return;

      const rotateY = (event.clientX / window.innerWidth - 0.5) * 8;
      const rotateX = (event.clientY / window.innerHeight - 0.5) * -8;

      element.style.transform = `
        rotateX(${rotateX}deg)
        rotateY(${rotateY}deg)
      `;
    };

    const resetTilt = () => {
      element.style.transform = "";
    };

    window.addEventListener("scroll", handleScroll);
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseleave", resetTilt);

    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseleave", resetTilt);
    };
  }, []);

  return (
    <section className="px-4 pb-24 pt-14 sm:px-6 sm:pt-20">
      <div className="container mx-auto text-center">
        <div className="mx-auto mb-6 inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700">
          Smart expense tracking, simplified
        </div>

        <h1 className="gradient-title mx-auto max-w-6xl pb-5 text-5xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl md:text-7xl lg:text-[88px]">
          Take Control of Your Finances with Spendora
        </h1>

        <p className="mx-auto mb-9 mt-3 max-w-2xl text-base leading-8 text-slate-600 sm:text-lg">
          Your personal finance workspace. Track expenses, manage accounts,
          plan budgets, and understand your spending habits with a clearer
          picture of your money.
        </p>

        <div className="mb-14 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/sign-up"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-linear-to-r from-blue-600 to-violet-600 px-7 py-3.5 font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:-translate-y-0.5 hover:from-blue-700 hover:to-violet-700"
          >
            Get Started
            <ArrowRight size={18} />
          </Link>

          <Link
            href="/sign-in"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-7 py-3.5 font-semibold text-blue-700 transition hover:border-violet-300 hover:bg-violet-50"
          >
            <LogIn size={17} />
            Login to Spendora
          </Link>
        </div>

        <div className="hero-image-wrapper mx-auto max-w-6xl">
          <div
            ref={imageRef}
            className="hero-image overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-2xl shadow-blue-900/10"
          >
            <Image
              src="/banner.png"
              alt="Spendora AI-powered expense tracking banner"
              width={1536}
              height={1024}
              priority
              sizes="(max-width: 768px) 100vw, 1152px"
              className="h-auto w-full rounded-2xl object-contain"
            />
          </div>
        </div>

        <p className="mt-5 text-xs tracking-wide text-slate-400">
          YOUR ACCOUNTS · YOUR TRANSACTIONS · YOUR FINANCIAL CLARITY
        </p>
      </div>
    </section>
  );
}