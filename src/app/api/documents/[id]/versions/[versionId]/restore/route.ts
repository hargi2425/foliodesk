import { getCurrentUser } from "@/lib/session";
import { canEdit, getAccess, getDocument, updateDocument } from "@/lib/documents";
import { createVersion, getVersion, listVersions } from "@/lib/versions";
import { uuid } from "@/lib/validation";
import { fail, handleError, ok } from "@/lib/http";

type Params = { params: Promise<{ id: string; versionId: string }> };

export async function POST(_request: Request, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("No active user", 401);

    const { id: rawId, versionId: rawVersionId } = await params;
    const id = uuid.parse(rawId);
    const versionId = uuid.parse(rawVersionId);

    const access = await getAccess(id, user.id);
    if (!access) return fail("Document not found", 404);
    if (!canEdit(access)) {
      return fail("You only have view access to this document", 403);
    }

    const version = await getVersion(id, versionId);
    if (!version) return fail("Version not found", 404);

    // Snapshot where we are now *before* overwriting, so restoring is itself
    // undoable. Without this, restoring an old version would silently destroy
    // the current one.
    const current = await getDocument(id);
    if (current) {
      // Credited to whoever actually wrote it, not to whoever is restoring —
      // the same rule the editor's own checkpoints follow.
      await createVersion(
        id,
        current.title,
        current.content,
        current.last_edited_by ?? current.owner_id,
      );
    }

    const document = await updateDocument(id, {
      title: version.title,
      content: version.content,
    });
    if (!document) return fail("Document not found", 404);

    return ok({ document, versions: await listVersions(id) });
  } catch (error) {
    return handleError(error);
  }
}
