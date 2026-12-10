"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { openItemWindow } from "@/lib/itemWindow";

/**
 * A report is no longer a page. Old /items/<id> links open the board and the
 * report's floating window, so there is one place to read a report.
 */
export default function ItemDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = Number(params?.id ?? "");

  useEffect(() => {
    if (Number.isFinite(id) && id > 0) openItemWindow(id);
    router.replace("/");
  }, [id, router]);

  return null;
}
