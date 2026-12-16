import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Fredoka, Instrument_Sans, Newsreader } from "next/font/google";
import AppShell from "@/components/AppShell";
import ClickSound from "@/components/ClickSound";
import ScrollProgress from "@/components/ScrollProgress";
import "./globals.css";

const sans = Instrument_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans-ui",
});

const serif = Newsreader({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-serif-display",
});

const fredoka = Fredoka({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-fredoka",
});

export const metadata: Metadata = {
  title: "Lost & Found — indexed search",
  icons: {
    icon: [
      { url: "/logo.svg", type: "image/svg+xml" },
      { url: "/logo.png", type: "image/png", sizes: "256x256" },
    ],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`h-full ${sans.variable} ${serif.variable} ${fredoka.variable}`}>
      <body className="min-h-full bg-paper font-sans text-ink antialiased">
        <ClickSound />
        <AppShell>
          <main>{children}</main>
        </AppShell>
        <ActiveFilterSummary />
        <ScrollProgress />
      </body>
    </html>
  );
}

function ActiveFilterSummary() {
  if (typeof window === "undefined") return null;
  const search = window.location.search;
  const params = new URLSearchParams(search);
  const filters: string[] = [];
  if (params.get("q")) filters.push(`search “${params.get("q")}”`);
  if (params.get("kind")) filters.push(`kind = ${params.get("kind")}`);
  if (params.get("category")) filters.push(`category = ${params.get("category")}`);
  if (params.get("status")) filters.push(`status = ${params.get("status")}`);
  if (params.get("from")) filters.push(`from ${params.get("from")}`);
  if (params.get("sort") && params.get("sort") !== "newest") filters.push(`sort = ${params.get("sort")}`);

  if (!filters.length) return null;

  return (
    <div className="mx-auto max-w-7xl bg-paper px-4 py-3">
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-olive">
        Showing results filtered by:
        {filters.map((f, i) => (
          <span
            key={`${f}-${i}`}
            className="rounded-full bg-cream px-2.5 py-0.5 text-[12px] font-semibold"
          >
            {f}
          </span>
        ))}
      </p>
    </div>
  );
}
