export type User = {
  id: string;
  name: string;
  email: string;
  role_title: string;
  accent: string;
};

/** Tiptap stores its document as a JSON tree; we persist it verbatim. */
export type EditorContent = {
  type: "doc";
  content?: unknown[];
};

export type DocumentRow = {
  id: string;
  title: string;
  content: EditorContent;
  owner_id: string;
  last_edited_by: string | null;
  created_at: string;
  updated_at: string;
};

export type DocumentSummary = DocumentRow & {
  owner_name: string;
  owner_email: string;
  /** "owner" when the viewer owns it, otherwise the permission they were granted. */
  access: "owner" | "edit" | "view";
};

export type Collaborator = {
  share_id: string;
  user_id: string;
  name: string;
  email: string;
  permission: "view" | "edit";
};

export const EMPTY_DOC: EditorContent = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export type VersionSummary = {
  id: string;
  title: string;
  word_count: number;
  saved_by: string | null;
  saved_by_name: string | null;
  saved_by_accent: string | null;
  created_at: string;
};

export type VersionDetail = VersionSummary & { content: EditorContent };
