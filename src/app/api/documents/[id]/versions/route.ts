import { getCurrentUser } from "@/lib/session";
import { getAccess } from "@/lib/documents";
import { listVersions } from "@/lib/versions";
import { uuid } from "@/lib/validation";
import { fail, handleError, ok } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

/** Anyone who can see the document can see its history. */
export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("No active user", 401);

    const id = uuid.parse((await params).id);
    const access = await getAccess(id, user.id);
    if (!access) return fail("Document not found", 404);

    return ok({ versions: await listVersions(id), access });
  } catch (error) {
    return handleError(error);
  }
}
