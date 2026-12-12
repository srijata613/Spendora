import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";

const clerkAppearance = {
  variables: {
    colorPrimary: "#4f46e5",
    colorBackground: "#ffffff",
    colorText: "#20295b",
    colorTextSecondary: "#64748b",
    colorInputBackground: "#f8faff",
    colorInputText: "#1e293b",
    borderRadius: "0.875rem",
    fontFamily: "inherit",
  },

  elements: {
    rootBox: "w-full",
    cardBox: "w-full !shadow-none",
    card: "!w-full !border-0 !bg-transparent !p-0 !shadow-none",

    headerTitle: "!text-2xl !font-bold !tracking-tight !text-[#20295b]",
    headerSubtitle: "!mt-2 !text-sm !text-slate-500",

    formFieldLabel: "!font-medium !text-slate-700",
    formFieldInput:
      "!rounded-xl !border-blue-100 !bg-[#f8faff] !text-slate-900 placeholder:!text-slate-400 focus:!border-violet-400",

    formFieldAction: "!text-violet-600 hover:!text-violet-700",

    formButtonPrimary:
      "!rounded-xl !bg-gradient-to-r !from-blue-600 !to-violet-600 !font-semibold !text-white !shadow-md !shadow-blue-600/15 hover:!from-blue-700 hover:!to-violet-700",

    socialButtonsBlockButton:
      "!rounded-xl !border-blue-100 !bg-white !text-slate-700 hover:!border-violet-200 hover:!bg-violet-50",

    socialButtonsBlockButtonText: "!font-medium !text-slate-700",

    dividerLine: "!bg-blue-100",
    dividerText: "!text-slate-400",

    footerActionText: "!text-slate-500",
    footerActionLink:
      "!font-semibold !text-violet-600 hover:!text-blue-700",

    identityPreviewText: "!text-slate-800",
    identityPreviewEditButton: "!text-violet-600",
  },
};

export default function SignUpPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-sm text-slate-500">
          Preparing your account creation page...
        </div>
      }
    >
      <SignUp
        routing="path"
        path="/sign-up"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/dashboard"
        signInFallbackRedirectUrl="/dashboard"
        appearance={clerkAppearance}
      />
    </Suspense>
  );
}