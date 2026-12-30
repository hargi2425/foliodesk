import { getCurrentUser } from "@/lib/session";
import {
  canEdit,
  deleteDocument,
  getAccess,
  getDocument,
  updateDocument,
} from "@/lib/documents";
import { snapshotBeforeUpdate } from "@/lib/versions";
import { updateDocumentSchema, uuid } from "@/lib/validation";
import { fail, handleError, ok } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("No active user", 401);

    const id = uuid.parse((await params).id);
    const access = await getAccess(id, user.id);

    // A user with no access is told the document does not exist, so the API
    // never confirms the existence of other people's documents.
    if (!access) return fail("Document not found", 404);

    const document = await getDocument(id);
    if (!document) return fail("Document not found", 404);

    return ok({ document, access });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("No active user", 401);

    const id = uuid.parse((await params).id);
    const access = await getAccess(id, user.id);
    if (!access) return fail("Document not found", 404);
    if (!canEdit(access)) return fail("You only have view access to this document", 403);

    const patch = updateDocumentSchema.parse(await request.json());

    // Checkpoint what is about to be replaced, before replacing it.
    let snapshotted = false;
    if (patch.content) {
      const current = await getDocument(id);
      if (current) snapshotted = await snapshotBeforeUpdate(current, user.id);
    }

    const document = await updateDocument(id, patch, user.id);
    if (!document) return fail("Document not found", 404);

    return ok({ document, access, snapshotted });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("No active user", 401);

    const id = uuid.parse((await params).id);
    const access = await getAccess(id, user.id);
    if (!access) return fail("Document not found", 404);
    if (access !== "owner") return fail("Only the owner can delete this document", 403);

    await deleteDocument(id);
    return ok({ deleted: true });
  } catch (error) {
    return handleError(error);
  }
}
