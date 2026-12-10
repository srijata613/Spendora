
import { Geist } from "next/font/google";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import { Toaster } from "sonner";

const geistSans = Geist({
  subsets: ["latin"],
});

export const metadata = {
  title: {
    default: "Spendora",
    template: "%s | Spendora",
  },
  description:
    "Your AI financial assistant that tracks expenses, predicts spending, and helps you save smarter.",
};

export default function RootLayout({ children }) {
  return (
    <ClerkProvider>
      <html lang="en">
        <body className={`${geistSans.className} antialiased`}>
          {children}
          <Toaster richColors position="top-right" />
        </body>
      </html>
    </ClerkProvider>
  );
}
