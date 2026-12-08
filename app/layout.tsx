import type { Metadata } from "next";
import type { ReactNode } from "react";
import AppShell from "@/components/AppShell";
import ClickSound from "@/components/ClickSound";
import "./globals.css";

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
    <html lang="en" className="h-full">
      <body className="min-h-full bg-slate-50 text-slate-900 antialiased">
        <ClickSound />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
