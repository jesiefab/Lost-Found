"use client";

import { useRouter } from "next/navigation";
import MessagesWindow from "@/components/MessagesWindow";

export default function MessagesPage() {
  const router = useRouter();

  return (
    <div
      className="min-h-screen"
      style={{ background: "linear-gradient(170deg,#39462b 0%,#45532f 55%,#3c482c 100%)" }}
    >
      <MessagesWindow onClose={() => router.push("/")} />
    </div>
  );
}
