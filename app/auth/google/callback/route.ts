import { NextResponse, type NextRequest } from "next/server";
import { exchangeCode } from "@/lib/google";
import {
  OAUTH_STATE_COOKIE,
  PROFILE_COOKIE,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  decodeProfile,
  encodeSession,
  safeNext,
  withProfile,
  type SessionUser,
} from "@/lib/session";
import { readProfiles } from "@/lib/profiles";

export const dynamic = "force-dynamic";

/** Google sends the visitor back here with a one-time code. */
export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const params = request.nextUrl.searchParams;

  const stored = request.cookies.get(OAUTH_STATE_COOKIE)?.value ?? "";
  const [expectedState, rawNext] = stored.split(":");
  const next = safeNext(rawNext);
  const stateMatches = Boolean(expectedState) && params.get("state") === expectedState;

  const fail = (reason: string) => {
    const target = new URL("/browse", origin);
    target.searchParams.set("signin", reason);
    const response = NextResponse.redirect(target);
    response.cookies.delete(OAUTH_STATE_COOKIE);
    return response;
  };

  if (!stateMatches) return fail("state");

  const code = params.get("code");
  if (!code) return fail(params.get("error") === "access_denied" ? "cancelled" : "no-code");

  const account = await exchangeCode(code, origin);
  if (!account) return fail("exchange");

  // The picture and bio are asked for by name from the board's public registry,
  // so they come back on a browser (or host) that never held this account's
  // cookie. Falls back to the browser's own saved profile, which is newer.
  const remembered = (await readProfiles([account.name]))[account.name.trim().toLowerCase()];
  const base: SessionUser =
    remembered && (remembered.bio || remembered.avatar)
      ? { ...account, bio: remembered.bio || undefined, avatar: remembered.avatar || undefined }
      : account;
  const saved = decodeProfile(request.cookies.get(PROFILE_COOKIE)?.value);
  // An empty browser profile must not wipe what the registry just restored.
  const user = withProfile(base, saved && (saved.bio || saved.avatar) ? saved : null);

  const response = NextResponse.redirect(new URL(next, origin));
  response.cookies.delete(OAUTH_STATE_COOKIE);
  response.cookies.set(SESSION_COOKIE, encodeSession(user), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
