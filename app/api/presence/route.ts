import { NextResponse, type NextRequest } from "next/server";
import { activeNames, clearPresence, touchPresence } from "@/lib/presence";
import { rememberProfile } from "@/lib/profiles";
import { SESSION_COOKIE, decodeSession, displayNameOf } from "@/lib/session";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/** Everyone seen in the last minute, by the name they show as. */
export async function GET() {
  return NextResponse.json({ active: await activeNames() }, { headers: NO_STORE });
}

/** The board pings this while it is open so its account counts as active. */
export async function POST(request: NextRequest) {
  const user = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "sign in first" }, { status: 401, headers: NO_STORE });
  await touchPresence(user.email, [user.name, displayNameOf(user)]);
  // Keeps the public registry current for a picture or bio saved before this
  // registry existed; unchanged profiles cost nothing.
  if (user.bio || user.avatar) {
    await rememberProfile([user.name, displayNameOf(user)], {
      bio: user.bio ?? "",
      avatar: user.avatar ?? "",
    });
  }
  return NextResponse.json({ active: true }, { headers: NO_STORE });
}

/** Leaving the page or signing out drops the account straight away. */
export async function DELETE(request: NextRequest) {
  const user = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (user) await clearPresence(user.email);
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
