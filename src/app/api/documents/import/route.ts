import { getCurrentUser } from "@/lib/session";
import { createDocument } from "@/lib/documents";
import { createVersion } from "@/lib/versions";
import { textToEditorContent, titleFromFilename } from "@/lib/import-text";
import { ALLOWED_UPLOAD_EXTENSIONS, MAX_UPLOAD_BYTES } from "@/lib/validation";
import { fail, handleError, ok } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail("No active user", 401);

    const form = await request.formData().catch(() => null);
    const file = form?.get("file");

    if (!(file instanceof File)) {
      return fail("Attach a file under the field name 'file'", 400);
    }

    const name = file.name ?? "";
    const extension = name.slice(name.lastIndexOf(".")).toLowerCase();

    if (!ALLOWED_UPLOAD_EXTENSIONS.includes(extension as ".txt" | ".md")) {
      return fail(
        `Only ${ALLOWED_UPLOAD_EXTENSIONS.join(" and ")} files are supported`,
        415,
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return fail(
        `That file is ${(file.size / 1024 / 1024).toFixed(2)} MB. The limit is 1 MB.`,
        413,
      );
    }

    const raw = await file.text();
    if (raw.trim().length === 0) return fail("That file is empty", 422);

    const content = textToEditorContent(raw, extension === ".md");
    const document = await createDocument(user.id, titleFromFilename(name), content);
    await createVersion(document.id, document.title, document.content, user.id);

    return ok({ document }, 201);
  } catch (error) {
    return handleError(error);
  }
}
