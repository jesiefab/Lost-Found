import { auth } from "@/auth";
import { json } from "./http";

export type SessionUser = { userId: string; name: string };

/**
 * The one gate for routes that need a signed-in student. Returns either the
 * session user or the 401 response the route should return unchanged.
 */
export async function sessionUser(): Promise<SessionUser | Response> {
  const session = await auth();
  const userId = session?.user?.id ?? "";
  const email = session?.user?.email ?? "";
  if (!userId || !email.toLowerCase().endsWith("@g.msuiit.edu.ph")) {
    return json({ error: "sign in with a @g.msuiit.edu.ph Google account" }, 401);
  }
  return { userId, name: session?.user?.name || email || userId };
}
