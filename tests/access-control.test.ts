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
  updateDocument,
} from "@/lib/documents";
import { textToEditorContent, titleFromFilename } from "@/lib/import-text";
import {
  countWords,
  createVersion,
  getVersion,
  listVersions,
  snapshotBeforeUpdate,
} from "@/lib/versions";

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
  await query(`delete from documents where title like '%fixture'`);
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

describe("version history", () => {
  it("counts words in a stored tree without rendering it", () => {
    const content = {
      type: "doc" as const,
      content: [
        { type: "heading", content: [{ type: "text", text: "Two words" }] },
        { type: "paragraph", content: [{ type: "text", text: "three more words" }] },
      ],
    };
    expect(countWords(content)).toBe(5);
    expect(countWords({ type: "doc", content: [{ type: "paragraph" }] })).toBe(0);
  });

  it("collapses a burst of edits by one person into a single snapshot", async () => {
    const doc = await createDocument(ids.owner, "Checkpoint fixture");

    const first = await snapshotBeforeUpdate(doc, ids.owner);
    const second = await snapshotBeforeUpdate(doc, ids.owner);
    const third = await snapshotBeforeUpdate(doc, ids.owner);

    expect(first).toBe(true);
    expect([second, third]).toEqual([false, false]);
    expect(await listVersions(doc.id)).toHaveLength(1);
  });

  it("preserves the outgoing editor's work, under their name, on a handover", async () => {
    const doc = await createDocument(ids.owner, "Handover fixture");

    // Alex writes. Within the checkpoint interval, so nothing is recorded yet.
    const draft = await updateDocument(
      doc.id,
      {
        content: {
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "alex wrote this draft" }] },
          ],
        },
      },
      ids.owner,
    );
    expect(draft).not.toBeNull();

    // Priya takes over and replaces it.
    const recorded = await snapshotBeforeUpdate(draft!, ids.collaborator);
    expect(recorded).toBe(true);

    const versions = await listVersions(doc.id);
    // The snapshot holds Alex's draft, credited to Alex — not Priya's incoming
    // edit, and not Priya's name.
    expect(versions[0].saved_by).toBe(ids.owner);
    expect(versions[0].word_count).toBe(4);

    const full = await getVersion(doc.id, versions[0].id);
    expect(JSON.stringify(full?.content)).toContain("alex wrote this draft");
  });

  it("returns a version's full content, and nothing for another document's version", async () => {
    const doc = await createDocument(ids.owner, "Preview fixture");
    const other = await createDocument(ids.owner, "Unrelated fixture");

    await createVersion(
      doc.id,
      "Saved title",
      { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "hello" }] }] },
      ids.owner,
    );
    const [version] = await listVersions(doc.id);

    const found = await getVersion(doc.id, version.id);
    expect(found?.title).toBe("Saved title");
    expect(JSON.stringify(found?.content)).toContain("hello");

    // The version id is real, but it does not belong to `other`.
    expect(await getVersion(other.id, version.id)).toBeNull();
  });

  it("deleting a document removes its history with it", async () => {
    const doc = await createDocument(ids.owner, "Cascade fixture");
    await createVersion(doc.id, "v", { type: "doc", content: [] }, ids.owner);
    expect(await listVersions(doc.id)).toHaveLength(1);

    await query(`delete from documents where id = $1`, [doc.id]);
    expect(await listVersions(doc.id)).toHaveLength(0);
  });
});
