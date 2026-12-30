import { z } from "zod";

export const uuid = z.string().uuid("Not a valid id");

export const titleSchema = z
  .string()
  .trim()
  .min(1, "Title cannot be empty")
  .max(200, "Title must be 200 characters or fewer");

/**
 * We accept the Tiptap document tree as-is but insist on the shape we persist,
 * so a malformed body can never corrupt a document.
 */
export const editorContentSchema = z.object({
  type: z.literal("doc"),
  content: z.array(z.unknown()).optional(),
});

export const createDocumentSchema = z.object({
  title: titleSchema.optional(),
  content: editorContentSchema.optional(),
});

export const updateDocumentSchema = z
  .object({
    title: titleSchema.optional(),
    content: editorContentSchema.optional(),
  })
  .refine((v) => v.title !== undefined || v.content !== undefined, {
    message: "Provide a title, content, or both",
  });

export const createShareSchema = z.object({
  userId: uuid,
  permission: z.enum(["view", "edit"]).default("edit"),
});

export const MAX_UPLOAD_BYTES = 1024 * 1024; // 1 MB
export const ALLOWED_UPLOAD_EXTENSIONS = [".txt", ".md"] as const;
