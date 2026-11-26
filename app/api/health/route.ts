import { errorResponse, json } from "@/lib/http";
import { probe } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    return json({ ok: true, store: await probe() });
  } catch (error) {
    return errorResponse(error);
  }
}
