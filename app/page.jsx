
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import Image from "next/image";
import Link from "next/link";

import {
  featuresData,
  howItWorksData,
  statsData,
  testimonialsData,
} from "@/data/landing";

import Header from "@/components/header";
import HeroSection from "@/components/hero";

export default function Home() {
  return (
    <>
      <Header />

      <main className="mt-40">
        {/* HERO */}
        <HeroSection />

        {/* TRUSTED BY */}
        <section className="py-10 fade-in">
          <div className="container mx-auto text-center">
            <p className="mb-6 text-gray-500">
              Trusted by professionals from
            </p>

            <div className="flex flex-wrap justify-center items-center gap-8 md:gap-12 opacity-70 text-xl font-semibold">
              <span>Google</span>
              <span>Amazon</span>
              <span>Stripe</span>
              <span>Notion</span>
            </div>
          </div>
        </section>

        {/* STATS */}
        <section className="bg-blue-50 py-20 fade-in">
          <div className="container mx-auto px-4">
            <div className="grid grid-cols-2 gap-8 text-center md:grid-cols-4">
              {statsData.map((stat, index) => (
                <div key={index}>
                  <div className="mb-2 text-4xl font-bold text-blue-600">
                    {stat.value}
                  </div>
                  <div className="text-lg text-gray-600">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FEATURES */}
        <section id="features" className="py-20 fade-in">
          <div className="container mx-auto px-4">
            <h2 className="mb-12 text-center text-3xl font-bold">
              Powerful Features for Smarter Finance
            </h2>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
              {featuresData.map((feature, index) => (
                <Card key={index} className="p-6 card-hover">
                  <CardContent className="space-y-4 pt-4">
                    {feature.icon}
                    <h3 className="text-xl font-semibold">
                      {feature.title}
                    </h3>
                    <p className="text-gray-600">
                      {feature.description}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section className="bg-blue-50 py-20 fade-in">
          <div className="container mx-auto px-4">
            <h2 className="mb-16 text-center text-3xl font-bold">
              How Spendora Works
            </h2>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
              {howItWorksData.map((step, index) => (
                <div key={index} className="px-4 text-center">
                  <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-blue-100">
                    {step.icon}
                  </div>

                  <h3 className="text-xl font-semibold">
                    {step.title}
                  </h3>

                  <p className="mt-2 text-gray-600">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* TESTIMONIALS */}
        <section id="testimonials" className="py-20 fade-in">
          <div className="container mx-auto px-4">
            <h2 className="mb-12 text-center text-3xl font-bold">
              What Our Users Say
            </h2>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
              {testimonialsData.map((testimonial, index) => (
                <Card key={index} className="p-6 card-hover">
                  <CardContent className="pt-4">
                    <div className="mb-4 flex items-center">
                      <Image
                        src={testimonial.image}
                        alt={testimonial.name}
                        width={48}
                        height={48}
                        className="rounded-full"
                      />

                      <div className="ml-4">
                        <div className="text-sm font-semibold">
                          {testimonial.name}
                        </div>

                        <div className="text-sm text-gray-500">
                          {testimonial.role}
                        </div>
                      </div>
                    </div>

                    <p className="text-gray-600">
                      &quot;{testimonial.quote}&quot;
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="bg-blue-700 py-20">
          <div className="container mx-auto px-4 text-center">
            <h2 className="mb-6 text-3xl font-bold text-white">
              Ready to Take Control of Your Finances?
            </h2>

            <p className="mb-8 text-lg text-gray-200">
              Join thousands of users managing their finances smarter.
            </p>

            <Link href="/dashboard">
              <Button
                size="lg"
                className="rounded-md bg-white px-6 py-3 text-purple-700 transition hover:bg-gray-100"
              >
                Get Started
              </Button>
            </Link>
          </div>
        </section>
      </main>

      {/* Marketing footer only */}
      <footer className="bg-slate-950 py-10 text-center text-sm text-slate-300">
        <p>© {new Date().getFullYear()} Spendora. All rights reserved.</p>
      </footer>
    </>
  );
}
