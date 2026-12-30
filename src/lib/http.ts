import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

/**
 * Converts anything thrown inside a route handler into an honest HTTP
 * response. Validation problems become 400s with field detail; everything
 * else is logged server-side and reported as a generic 500 so we never leak
 * database internals to the client.
 */
export function handleError(error: unknown) {
  if (error instanceof ZodError) {
    return fail("Request validation failed", 400, {
      issues: error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  console.error("[foliodesk] unhandled route error:", error);
  return fail("Something went wrong on our side", 500);
}
