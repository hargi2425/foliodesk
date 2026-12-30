import { query, queryOne } from "./db";
import type { Collaborator, DocumentRow, DocumentSummary, EditorContent } from "./types";
import { EMPTY_DOC } from "./types";

export type Access = "owner" | "edit" | "view" | null;

/**
 * The single source of truth for "what may this user do with this document".
 * Every route handler calls this before reading or writing. Returns null when
 * the user may not even know the document exists.
 */
export async function getAccess(documentId: string, userId: string): Promise<Access> {
  const row = await queryOne<{ owner_id: string; permission: string | null }>(
    `select d.owner_id, s.permission
       from documents d
       left join document_shares s
         on s.document_id = d.id and s.user_id = $2
      where d.id = $1`,
    [documentId, userId],
  );

  if (!row) return null;
  if (row.owner_id === userId) return "owner";
  if (row.permission === "edit") return "edit";
  if (row.permission === "view") return "view";
  return null;
}

export function canEdit(access: Access): boolean {
  return access === "owner" || access === "edit";
}

export async function listDocumentsForUser(userId: string): Promise<DocumentSummary[]> {
  return query<DocumentSummary>(
    `select d.id, d.title, d.content, d.owner_id, d.last_edited_by,
            d.created_at, d.updated_at,
            u.name  as owner_name,
            u.email as owner_email,
            case when d.owner_id = $1 then 'owner' else s.permission end as access
       from documents d
       join users u on u.id = d.owner_id
       left join document_shares s
         on s.document_id = d.id and s.user_id = $1
      where d.owner_id = $1 or s.user_id = $1
      order by d.updated_at desc`,
    [userId],
  );
}

export async function getDocument(documentId: string): Promise<DocumentRow | null> {
  return queryOne<DocumentRow>(
    `select id, title, content, owner_id, last_edited_by, created_at, updated_at
       from documents where id = $1`,
    [documentId],
  );
}

export async function createDocument(
  ownerId: string,
  title?: string,
  content?: EditorContent,
): Promise<DocumentRow> {
  const row = await queryOne<DocumentRow>(
    `insert into documents (owner_id, title, content)
     values ($1, coalesce($2, 'Untitled document'), coalesce($3::jsonb, $4::jsonb))
     returning id, title, content, owner_id, last_edited_by, created_at, updated_at`,
    [ownerId, title ?? null, content ? JSON.stringify(content) : null, JSON.stringify(EMPTY_DOC)],
  );
  if (!row) throw new Error("Failed to create document");
  return row;
}

export async function updateDocument(
  documentId: string,
  patch: { title?: string; content?: EditorContent },
  editorId?: string,
): Promise<DocumentRow | null> {
  return queryOne<DocumentRow>(
    `update documents
        set title          = coalesce($2, title),
            content        = coalesce($3::jsonb, content),
            last_edited_by = coalesce($4, last_edited_by)
      where id = $1
      returning id, title, content, owner_id, last_edited_by, created_at, updated_at`,
    [
      documentId,
      patch.title ?? null,
      patch.content ? JSON.stringify(patch.content) : null,
      editorId ?? null,
    ],
  );
}

export async function deleteDocument(documentId: string): Promise<void> {
  await query(`delete from documents where id = $1`, [documentId]);
}

export async function listCollaborators(documentId: string): Promise<Collaborator[]> {
  return query<Collaborator>(
    `select s.id as share_id, u.id as user_id, u.name, u.email, s.permission
       from document_shares s
       join users u on u.id = s.user_id
      where s.document_id = $1
      order by s.created_at asc`,
    [documentId],
  );
}

export async function shareDocument(
  documentId: string,
  userId: string,
  permission: "view" | "edit",
): Promise<void> {
  await query(
    `insert into document_shares (document_id, user_id, permission)
     values ($1, $2, $3)
     on conflict (document_id, user_id)
       do update set permission = excluded.permission`,
    [documentId, userId, permission],
  );
}

export async function revokeShare(documentId: string, userId: string): Promise<void> {
  await query(`delete from document_shares where document_id = $1 and user_id = $2`, [
    documentId,
    userId,
  ]);
}
