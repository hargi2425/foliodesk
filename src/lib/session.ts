import { cookies } from "next/headers";
import { queryOne, query } from "./db";
import type { User } from "./types";

export const DEMO_USER_COOKIE = "foliodesk_demo_user";

const USER_COLUMNS = "id, name, email, role_title, accent";

export async function listUsers(): Promise<User[]> {
  return query<User>(`select ${USER_COLUMNS} from users order by created_at asc`);
}

export async function getUserById(id: string): Promise<User | null> {
  return queryOne<User>(`select ${USER_COLUMNS} from users where id = $1`, [id]);
}

/**
 * SIMULATED AUTHENTICATION.
 *
 * The assignment asks for a sharing model that reviewers can exercise without
 * registering. We therefore identify the caller by a cookie holding a seeded
 * user id, and fall back to the first seeded user. This is NOT a security
 * boundary — anyone can set the cookie — and it is documented as such in the
 * README. Every API route still performs its authorization check server-side
 * against this resolved identity, so swapping this function for a real session
 * lookup is the only change real auth would require.
 */
export async function getCurrentUser(): Promise<User | null> {
  const store = await cookies();
  const id = store.get(DEMO_USER_COOKIE)?.value;

  if (id) {
    const user = await getUserById(id);
    if (user) return user;
  }

  return queryOne<User>(
    `select ${USER_COLUMNS} from users order by created_at asc limit 1`,
  );
}
