import { query, queryOne } from "./db";
import type { DocumentRow, EditorContent } from "./types";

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

/**
 * How long after the last snapshot a new edit earns another one.
 *
 * Autosave fires roughly once a second while someone types. Snapshotting every
 * save would bury the useful history in noise and grow the table without
 * bound. Two minutes keeps a burst of typing as a single entry while still
 * capturing the shape of a working session. A different editor always gets
 * their own entry regardless of timing, because "who changed this" is the
 * question history is usually asked.
 */
export const CHECKPOINT_INTERVAL_MS = 2 * 60 * 1000;

/** Counts words in a Tiptap tree without rendering it. */
export function countWords(content: EditorContent): number {
  const parts: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const record = node as Record<string, unknown>;
    if (typeof record.text === "string") parts.push(record.text);
    if (Array.isArray(record.content)) record.content.forEach(walk);
  };
  walk(content);
  return parts.join(" ").trim().split(/\s+/).filter(Boolean).length;
}

export async function listVersions(documentId: string): Promise<VersionSummary[]> {
  return query<VersionSummary>(
    `select v.id, v.title, v.word_count, v.saved_by, v.created_at,
            u.name   as saved_by_name,
            u.accent as saved_by_accent
       from document_versions v
       left join users u on u.id = v.saved_by
      where v.document_id = $1
      order by v.created_at desc
      limit 50`,
    [documentId],
  );
}

export async function getVersion(
  documentId: string,
  versionId: string,
): Promise<VersionDetail | null> {
  return queryOne<VersionDetail>(
    `select v.id, v.title, v.content, v.word_count, v.saved_by, v.created_at,
            u.name   as saved_by_name,
            u.accent as saved_by_accent
       from document_versions v
       left join users u on u.id = v.saved_by
      where v.document_id = $1 and v.id = $2`,
    [documentId, versionId],
  );
}

export async function createVersion(
  documentId: string,
  title: string,
  content: EditorContent,
  savedBy: string | null,
): Promise<void> {
  await query(
    `insert into document_versions (document_id, title, content, word_count, saved_by)
     values ($1, $2, $3::jsonb, $4, $5)`,
    [documentId, title, JSON.stringify(content), countWords(content), savedBy],
  );
}

/**
 * Takes a snapshot of the state that is about to be replaced, if one is due.
 *
 * The snapshot is of the *current* content, not the incoming edit, and it is
 * credited to whoever last wrote it. That ordering is what makes the feature
 * useful: if Alex writes a draft and Priya then replaces it, the draft is what
 * needs preserving, under Alex's name. Snapshotting the incoming edit instead
 * would quietly lose exactly the work a history is supposed to protect.
 *
 * Returns whether it recorded anything, so callers need not guess.
 */
export async function snapshotBeforeUpdate(
  current: DocumentRow,
  editorId: string,
): Promise<boolean> {
  const previousEditor = current.last_edited_by ?? current.owner_id;

  const latest = await queryOne<{ created_at: string }>(
    `select created_at
       from document_versions
      where document_id = $1
      order by created_at desc
      limit 1`,
    [current.id],
  );

  if (latest) {
    const age = Date.now() - new Date(latest.created_at).getTime();
    // A handover always earns an entry; otherwise wait out the interval.
    if (previousEditor === editorId && age < CHECKPOINT_INTERVAL_MS) return false;
  }

  await createVersion(current.id, current.title, current.content, previousEditor);
  return true;
}
