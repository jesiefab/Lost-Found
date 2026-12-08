"use client";

import { useRouter } from "next/navigation";
import NotificationsWindow from "@/components/NotificationsWindow";

export default function NotificationsPage() {
  const router = useRouter();

  return (
    <div
      className="min-h-screen"
      style={{ background: "linear-gradient(170deg,#39462b 0%,#45532f 55%,#3c482c 100%)" }}
    >
      <NotificationsWindow
        onClose={() => router.push("/")}
        onOpenMessages={() => router.push("/messages")}
      />
    </div>
  );
}
