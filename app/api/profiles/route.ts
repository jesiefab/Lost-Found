import { NextResponse, type NextRequest } from "next/server";
import { readProfiles } from "@/lib/profiles";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * What any visitor may see about a poster: their picture and bio, never their
 * email. `?name=faye%20wong` — repeat the parameter for several posters.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const names = request.nextUrl.searchParams.getAll("name");
  const profiles = await readProfiles(names);
  return NextResponse.json({ profiles }, { headers: NO_STORE });
}
