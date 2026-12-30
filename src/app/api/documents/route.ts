import { getCurrentUser } from "@/lib/session";
import { createDocument, listDocumentsForUser } from "@/lib/documents";
import { createVersion } from "@/lib/versions";
import { createDocumentSchema } from "@/lib/validation";
import { fail, handleError, ok } from "@/lib/http";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("No active user", 401);
    return ok({ documents: await listDocumentsForUser(user.id) });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("No active user", 401);

    const body = await request.json().catch(() => ({}));
    const { title, content } = createDocumentSchema.parse(body);

    const document = await createDocument(user.id, title, content);

    // Record the starting point, so a document's history is complete from
    // birth rather than beginning at its first edit.
    await createVersion(document.id, document.title, document.content, user.id);

    return ok({ document }, 201);
  } catch (error) {
    return handleError(error);
  }
}
