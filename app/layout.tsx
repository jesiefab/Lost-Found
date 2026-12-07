import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Fredoka } from "next/font/google";
import UiClickSound from "@/components/UiClickSound";
import "./globals.css";

const fredoka = Fredoka({
  subsets: ["latin"],
  variable: "--font-fredoka",
  display: "swap",
});

export const metadata: Metadata = {
  title: "MSU-IIT Lost & Found — Browse",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`h-full ${fredoka.variable}`}>
      <body className={`min-h-full text-slate-900 antialiased ${fredoka.className}`}>
        <UiClickSound />
        {children}
      </body>
    </html>
  );
}
