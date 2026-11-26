/**
 * The two things every route handler shares: a no-store JSON response and one
 * place that turns a `StoreError` into the status it carries.
 */

import { StoreError } from "./store/types";

const NO_STORE = { "Cache-Control": "no-store" };

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    if (body && typeof body === "object" && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

/** One mechanism for POST, PATCH and DELETE. */
export function ownerToken(request: Request): string {
  return (request.headers.get("x-owner-token") ?? "").trim();
}

export function itemId(value: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new StoreError("not_found", `item ${value} does not exist`);
  }
  return parsed;
}

export function errorResponse(error: unknown): Response {
  if (error instanceof StoreError) {
    return json(
      { error: error.message, outcome_unknown: error.outcomeUnknown, hint: error.hint },
      error.status,
    );
  }
  console.error(error);
  const message = error instanceof Error ? error.message : "internal error";
  return json({ error: message }, 500);
}
