import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "MSU-IIT Lost & Found",
};

export default function Home() {
  return (
    <div className="relative h-screen w-full overflow-hidden bg-[#f2c930]">
      {/* The landing artwork fills the viewport (top-aligned) so there is no
          empty white space or letterboxing on any device. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/landing.svg"
        alt="MSU-IIT Lost and Found — a university-based lost and found digital hub. Every lost item deserves a way home!"
        draggable={false}
        className="absolute inset-0 h-full w-full select-none object-cover object-top"
      />

      {/* Placed in the artwork's top bar, and sized in percentages so it keeps
          its position and proportions at every screen width. */}
      <Link
        href="/browse"
        className="absolute flex items-center justify-center rounded-full bg-[#b22e21] font-semibold leading-none text-[#f7e3b0] transition-colors hover:bg-[#9d281d]"
        style={{
          right: "4.94%",
          top: "2.22%",
          width: "12%",
          height: "5.33%",
          fontSize: "clamp(7px, 0.8vw, 15px)",
        }}
      >
        click to browse
      </Link>
    </div>
  );
}