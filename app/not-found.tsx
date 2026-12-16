import Link from "next/link";
import { BOARD_BG } from "@/lib/boardBackground";

export default function NotFound() {
  return (
    <main
      className="flex min-h-screen flex-col items-center justify-center gap-3 px-6 py-12 text-center font-fredoka"
      style={{ background: BOARD_BG }}
    >
      {/* The illustration is transparent, so it sits straight on the backdrop. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/not-found.svg"
        alt=""
        width={460.5}
        height={282.75}
        className="h-auto w-full max-w-[300px]"
      />
      <p className="max-w-sm text-[13px] leading-[1.55] text-cream/70">
        The page you&apos;re looking for doesn&apos;t exist or has moved.
      </p>
      <Link
        href="/"
        className="mt-1 rounded-md bg-red px-4 py-2 text-[12.5px] font-semibold text-paper shadow-[0_10px_24px_rgba(15,23,42,0.28)] transition hover:bg-red-deep"
      >
        Back to board
      </Link>
    </main>
  );
}
