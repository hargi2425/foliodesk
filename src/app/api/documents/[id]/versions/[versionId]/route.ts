import { getCurrentUser } from "@/lib/session";
import { getAccess } from "@/lib/documents";
import { getVersion } from "@/lib/versions";
import { uuid } from "@/lib/validation";
import { fail, handleError, ok } from "@/lib/http";

type Params = { params: Promise<{ id: string; versionId: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("No active user", 401);

    const { id: rawId, versionId: rawVersionId } = await params;
    const id = uuid.parse(rawId);
    const versionId = uuid.parse(rawVersionId);

    const access = await getAccess(id, user.id);
    if (!access) return fail("Document not found", 404);

    const version = await getVersion(id, versionId);
    if (!version) return fail("Version not found", 404);

    return ok({ version, access });
  } catch (error) {
    return handleError(error);
  }
}
