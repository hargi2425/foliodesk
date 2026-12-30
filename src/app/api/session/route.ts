import { cookies } from "next/headers";
import { DEMO_USER_COOKIE, getCurrentUser, getUserById } from "@/lib/session";
import { fail, handleError, ok } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { z } from "zod";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("No demo users exist. Run `npm run db:setup`.", 503);
    return ok({ user });
  } catch (error) {
    return handleError(error);
  }
}

/** Switches the active demo identity. See the note in lib/session.ts. */
export async function POST(request: Request) {
  try {
    const { userId } = z.object({ userId: uuid }).parse(await request.json());

    const user = await getUserById(userId);
    if (!user) return fail("That demo user does not exist", 404);

    const store = await cookies();
    store.set(DEMO_USER_COOKIE, user.id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
      secure: process.env.NODE_ENV === "production",
    });

    return ok({ user });
  } catch (error) {
    return handleError(error);
  }
}
