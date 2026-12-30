import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pool, query } from "@/lib/db";
import {
  canEdit,
  createDocument,
  getAccess,
  listCollaborators,
  listDocumentsForUser,
  revokeShare,
  shareDocument,
} from "@/lib/documents";
import { textToEditorContent, titleFromFilename } from "@/lib/import-text";

/**
 * Integration tests against the real schema. Each run creates its own isolated
 * users and documents and removes them afterwards, so the tests are safe to
 * run repeatedly against a shared database.
 */

const suffix = `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const ids = { owner: "", collaborator: "", outsider: "", document: "" };

async function createUser(label: string): Promise<string> {
  const rows = await query<{ id: string }>(
    `insert into users (name, email) values ($1, $2) returning id`,
    [`${label} ${suffix}`, `${label}.${suffix}@example.test`],
  );
  return rows[0].id;
}

beforeAll(async () => {
  ids.owner = await createUser("owner");
  ids.collaborator = await createUser("collaborator");
  ids.outsider = await createUser("outsider");

  const doc = await createDocument(ids.owner, "Access control fixture");
  ids.document = doc.id;
});

afterAll(async () => {
  await query(`delete from users where email like $1`, [`%.${suffix}@example.test`]);
  await pool.end();
});

describe("document access control", () => {
  it("grants the owner full access to their own document", async () => {
    const access = await getAccess(ids.document, ids.owner);
    expect(access).toBe("owner");
    expect(canEdit(access)).toBe(true);
  });

  it("denies a user who has never been granted access", async () => {
    expect(await getAccess(ids.document, ids.outsider)).toBeNull();
  });

  it("grants a shared user the permission they were given", async () => {
    await shareDocument(ids.document, ids.collaborator, "edit");
    expect(await getAccess(ids.document, ids.collaborator)).toBe("edit");

    await shareDocument(ids.document, ids.collaborator, "view");
    const viewAccess = await getAccess(ids.document, ids.collaborator);
    expect(viewAccess).toBe("view");
    expect(canEdit(viewAccess)).toBe(false);
  });

  it("re-sharing updates the existing grant instead of duplicating it", async () => {
    await shareDocument(ids.document, ids.collaborator, "edit");
    await shareDocument(ids.document, ids.collaborator, "edit");

    const collaborators = await listCollaborators(ids.document);
    const matches = collaborators.filter((c) => c.user_id === ids.collaborator);
    expect(matches).toHaveLength(1);
    expect(matches[0].permission).toBe("edit");
  });

  it("refuses to record the owner as a collaborator on their own document", async () => {
    await expect(shareDocument(ids.document, ids.owner, "edit")).rejects.toThrow(
      /owner_cannot_be_collaborator/,
    );
  });

  it("revoking access removes it immediately", async () => {
    await shareDocument(ids.document, ids.collaborator, "edit");
    expect(await getAccess(ids.document, ids.collaborator)).toBe("edit");

    await revokeShare(ids.document, ids.collaborator);
    expect(await getAccess(ids.document, ids.collaborator)).toBeNull();
  });

  it("lists owned and shared documents separately, and hides the rest", async () => {
    await shareDocument(ids.document, ids.collaborator, "edit");

    const ownerDocs = await listDocumentsForUser(ids.owner);
    expect(ownerDocs.find((d) => d.id === ids.document)?.access).toBe("owner");

    const collaboratorDocs = await listDocumentsForUser(ids.collaborator);
    expect(collaboratorDocs.find((d) => d.id === ids.document)?.access).toBe("edit");

    const outsiderDocs = await listDocumentsForUser(ids.outsider);
    expect(outsiderDocs.find((d) => d.id === ids.document)).toBeUndefined();
  });
});

describe("text import", () => {
  it("keeps paragraphs apart and line breaks inside them", () => {
    const doc = textToEditorContent("First line\nSecond line\n\nNew paragraph", false);
    expect(doc.content).toHaveLength(2);
    const [first] = doc.content as Array<{ content: Array<{ type: string }> }>;
    expect(first.content.some((node) => node.type === "hardBreak")).toBe(true);
  });

  it("reads Markdown headings and lists as structure, not literal text", () => {
    const doc = textToEditorContent("# Title\n\n- one\n- two", true);
    const types = (doc.content as Array<{ type: string }>).map((n) => n.type);
    expect(types).toEqual(["heading", "bulletList"]);
  });

  it("stores HTML in an uploaded file as literal text, never as markup", () => {
    const doc = textToEditorContent("<script>alert(1)</script>", false);
    const json = JSON.stringify(doc);
    expect(json).toContain("<script>alert(1)</script>");
    const [paragraph] = doc.content as Array<{ content: Array<{ type: string }> }>;
    expect(paragraph.content.every((node) => node.type === "text")).toBe(true);
  });

  it("still recognises a list when the file ends with a newline", () => {
    const doc = textToEditorContent("# Title\n\n- one\n- two\n", true);
    const types = (doc.content as Array<{ type: string }>).map((n) => n.type);
    expect(types).toEqual(["heading", "bulletList"]);
  });

  it("derives a document title from the filename", () => {
    expect(titleFromFilename("meeting-notes.final.txt")).toBe("meeting-notes.final");
    expect(titleFromFilename(".txt")).toBe("Imported document");
  });
});
