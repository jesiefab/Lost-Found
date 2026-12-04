import { auth } from "@/auth";
import { toPublic } from "@/lib/dsa/types";
import { json } from "@/lib/http";
import { readBoard } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const session = await auth();
  const userId = session?.user?.id;
  const email = session?.user?.email ?? "";
  if (!userId || !email.toLowerCase().endsWith("@g.msuiit.edu.ph")) {
    return json({ error: "sign in with a @g.msuiit.edu.ph Google account" }, 401);
  }

  const { items } = await readBoard();
  const mine = items
    .filter((item) => item.ownerToken === userId)
    .map((item) => ({ ...toPublic(item), mine: true }));
  return json({ items: mine });
}