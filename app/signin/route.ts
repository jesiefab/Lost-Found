import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { authorizationUrl, googleConfigured } from "@/lib/google";
import { OAUTH_STATE_COOKIE } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Sends the visitor to Google's own sign-in page. The random `state` is kept in
 * an HTTP-only cookie so the callback can prove the answer came from us.
 */
export function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;

  if (!googleConfigured()) {
    return NextResponse.redirect(new URL("/signin/setup", origin));
  }

  const requested = request.nextUrl.searchParams.get("next");
  const next = requested && requested.startsWith("/") && !requested.startsWith("//") ? requested : "/browse";
  const state = randomBytes(16).toString("hex");

  const response = NextResponse.redirect(authorizationUrl(origin, state));
  response.cookies.set(OAUTH_STATE_COOKIE, `${state}:${next}`, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
