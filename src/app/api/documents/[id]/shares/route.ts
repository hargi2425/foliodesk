import { getCurrentUser } from "@/lib/session";
import {
  getAccess,
  listCollaborators,
  revokeShare,
  shareDocument,
} from "@/lib/documents";
import { createShareSchema, uuid } from "@/lib/validation";
import { fail, handleError, ok } from "@/lib/http";
import { getUserById } from "@/lib/session";

type Params = { params: Promise<{ id: string }> };

/** Anyone with access may see who else a document is shared with. */
export async function GET(_request: Request, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("No active user", 401);

    const id = uuid.parse((await params).id);
    const access = await getAccess(id, user.id);
    if (!access) return fail("Document not found", 404);

    return ok({ collaborators: await listCollaborators(id), access });
  } catch (error) {
    return handleError(error);
  }
}

/** Only the owner may grant access. */
export async function POST(request: Request, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("No active user", 401);

    const id = uuid.parse((await params).id);
    const access = await getAccess(id, user.id);
    if (!access) return fail("Document not found", 404);
    if (access !== "owner") return fail("Only the owner can share this document", 403);

    const { userId, permission } = createShareSchema.parse(await request.json());

    if (userId === user.id) return fail("You already own this document", 400);
    if (!(await getUserById(userId))) return fail("That user does not exist", 404);

    await shareDocument(id, userId, permission);
    return ok({ collaborators: await listCollaborators(id) }, 201);
  } catch (error) {
    return handleError(error);
  }
}

/** Only the owner may revoke access. */
export async function DELETE(request: Request, { params }: Params) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("No active user", 401);

    const id = uuid.parse((await params).id);
    const access = await getAccess(id, user.id);
    if (!access) return fail("Document not found", 404);
    if (access !== "owner") return fail("Only the owner can manage sharing", 403);

    const target = new URL(request.url).searchParams.get("userId");
    const userId = uuid.parse(target);

    await revokeShare(id, userId);
    return ok({ collaborators: await listCollaborators(id) });
  } catch (error) {
    return handleError(error);
  }
}
