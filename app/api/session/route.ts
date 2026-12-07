import { NextResponse, type NextRequest } from "next/server";
import {
  MAX_BIO,
  MAX_DISPLAY_NAME,
  MAX_SESSION_COOKIE,
  PROFILE_COOKIE,
  PROFILE_MAX_AGE,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  decodeSession,
  encodeProfile,
  encodeSession,
  type SessionUser,
} from "@/lib/session";
import { rememberProfile } from "@/lib/profiles";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

const AVATAR_SHAPE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  };
}

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status, headers: NO_STORE });
}

/** Who is signed in, according to the session cookie. */
export function GET(request: NextRequest) {
  const user = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
  return NextResponse.json({ user }, { headers: NO_STORE });
}

/** Sign out: the cookie is the whole session, so dropping it is enough. */
export function DELETE() {
  const response = NextResponse.json({ user: null }, { headers: NO_STORE });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}

/** Settings → Edit profile: rewrite the session with the account's choices. */
export async function PATCH(request: NextRequest) {
  const current = decodeSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!current) return fail("sign in first", 401);

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  const displayName =
    typeof body.displayName === "string" ? body.displayName.trim().replace(/\s+/g, " ") : "";
  if (displayName.length < 2) return fail("a display name needs at least 2 characters");
  if (displayName.length > MAX_DISPLAY_NAME)
    return fail(`a display name can be at most ${MAX_DISPLAY_NAME} characters`);

  const bio = typeof body.bio === "string" ? body.bio.trim() : "";
  if (bio.length > MAX_BIO) return fail(`a bio can be at most ${MAX_BIO} characters`);

  const avatar = typeof body.avatar === "string" ? body.avatar.trim() : "";
  if (avatar && !AVATAR_SHAPE.test(avatar))
    return fail("that picture can't be used — pick a JPG, PNG or WebP");

  const next: SessionUser = { ...current, displayName, bio, avatar };
  const encoded = encodeSession(next);
  if (encoded.length > MAX_SESSION_COOKIE)
    return fail("that picture is too large — try a smaller one");

  // Other visitors read the picture and bio from the board's public registry,
  // not from this browser's cookie.
  await rememberProfile([current.name, displayName], { bio, avatar });

  const response = NextResponse.json({ user: next }, { headers: NO_STORE });
  response.cookies.set(SESSION_COOKIE, encoded, cookieOptions());
  // Kept past sign-out so the next sign-in on this browser has the profile.
  response.cookies.set(
    PROFILE_COOKIE,
    encodeProfile({ email: current.email, displayName, bio, avatar }),
    { ...cookieOptions(), maxAge: PROFILE_MAX_AGE },
  );
  return response;
}
