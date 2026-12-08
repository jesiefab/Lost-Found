"use client";

import { useRouter } from "next/navigation";
import NotificationsWindow from "@/components/NotificationsWindow";
import { BOARD_BG } from "@/lib/boardBackground";

export default function NotificationsPage() {
  const router = useRouter();

  return (
    <div
      className="min-h-screen"
      style={{ background: BOARD_BG }}
    >
      <NotificationsWindow
        onClose={() => router.push("/")}
        onOpenMessages={() => router.push("/messages")}
      />
    </div>
  );
}
