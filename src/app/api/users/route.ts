import { listUsers } from "@/lib/session";
import { handleError, ok } from "@/lib/http";

export async function GET() {
  try {
    return ok({ users: await listUsers() });
  } catch (error) {
    return handleError(error);
  }
}
