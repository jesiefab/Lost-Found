"use client";

import { useRouter } from "next/navigation";
import MessagesWindow from "@/components/MessagesWindow";
import { BOARD_BG } from "@/lib/boardBackground";
import { openItemWindow } from "@/lib/itemWindow";

export default function MessagesPage() {
  const router = useRouter();

  return (
    <div
      className="min-h-screen"
      style={{ background: BOARD_BG }}
    >
      <MessagesWindow
        onClose={() => router.push("/")}
        onOpenReport={(itemId) => openItemWindow(itemId)}
      />
    </div>
  );
}
