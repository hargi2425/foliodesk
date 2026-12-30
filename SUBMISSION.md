# Submission — AI-Native Full Stack Developer

**Candidate:** Hargi Vara
**Project:** FolioDesk — a lightweight collaborative document workspace

---

## What is included

| Item | Where | Status |
|---|---|---|
| Source code | this repository | ✅ |
| `README.md` — setup, run, demo accounts, limitations | repo root | ✅ |
| `ARCHITECTURE.md` — design, schema, tradeoffs, next steps | repo root | ✅ |
| `AI_WORKFLOW.md` — how AI was used and verified | repo root | ✅ |
| `SUBMISSION.md` — this file | repo root | ✅ |
| `WALKTHROUGH_SCRIPT.md` — the script for the video | repo root | ✅ |
| Live deployment URL | <https://foliodesk-eight.vercel.app> | ✅ |
| Walkthrough video URL | — | ⬜ **fill in before submitting** |

> Nothing above is a placeholder pretending to be real. The one blank row is
> blank because it is not done yet; fill it in and delete this note.

---

## Demo accounts

No registration, no passwords. Switch identity from the bottom-left of the
sidebar — it is labelled *Demo accounts · simulated sign-in*.

| Name | Email |
|---|---|
| Alex Rivera | `alex@foliodesk.dev` |
| Priya Nair | `priya@foliodesk.dev` |
| Sam Okafor | `sam@foliodesk.dev` |

**To review sharing in about a minute:**

1. As **Alex**, open *Welcome to FolioDesk* → **Share** → give **Sam** *Edit*
2. Switch to **Sam** → **Shared with me** → open it → type something
   (note: no Share or Delete button — Sam is not the owner)
3. Switch back to **Alex** → reload → Sam's edit is there
4. **Share** → **Remove** next to Sam
5. Switch to **Sam** → it is gone, and the direct URL shows *Document unavailable*

---

## Working functionality

Everything listed here was exercised against a running app and a real database,
not inferred from the code.

**Documents** — create, rename, edit, reopen, delete (owner only); owned and
shared views with counts; title search; owner and last-modified on every card;
loading, empty and error states.

**Editor** — bold, italic, underline, headings 1–3, bulleted and numbered lists,
undo/redo, keyboard shortcuts, word count, editable title. Debounced autosave
with a stale-response guard, so the indicator cannot claim "saved" while newer
text is unsaved. Formatting survives refresh, reopening and switching users.

**Import** — `.txt` and `.md` to a new document; title from filename; paragraphs
and line breaks preserved; Markdown headings and lists become real headings and
lists. Verified rejections: unsupported type `415`, empty file `422`, over 1 MB
`413`.

**Sharing** — one owner per document; grant view or edit; revoke; shared users
see their permission; only the owner can manage sharing or delete. Enforced
server-side on every operation. A user with no grant gets `404`, so the API
never confirms another user's document exists.

**Version history** *(optional stretch item)* — snapshots on creation, on a
change of editor, and at most once every two minutes during a typing burst.
History panel lists who saved what and when; any version can be previewed and
restored. Restoring saves the current state first, so it is undoable. Verified
live: view-only users get `403` on restore.

**Role-based sharing permissions** *(optional stretch item)* — view and edit are
distinct and separately enforced. Verified live: a `view` holder reads with
`200` and is refused writes with `403`; upgrading to `edit` updates the existing
grant rather than duplicating it.

**Persistence** — PostgreSQL, Tiptap JSON stored as `jsonb`. The app lives in
its own `foliodesk` schema so it can share a database safely.

---

## Verified tests

`npm test` — **17 passing.** Integration tests against the real schema, with
self-cleaning fixtures.

Covered: owner access · denial for an unrelated user · granted view/edit
permissions · duplicate shares collapsing into one grant · database rejecting an
owner as their own collaborator · revocation taking effect · owned / shared /
hidden split in the document list · paragraph and line-break handling on import ·
Markdown headings and lists · the same with a trailing newline (regression) ·
HTML stored as literal text · title derived from filename · word counting ·
typing bursts collapsing into one snapshot · a second editor always getting
their own snapshot · version ids not leaking across documents · history
cascading away with its document.

Also clean: `npm run lint`, `npm run build`, `tsc --noEmit`.

---

## Incomplete or intentionally excluded

Deliberate scope cuts for a four-hour build, each explained in
`ARCHITECTURE.md`.

- **No real authentication** — simulated users; the security boundary is stated
  plainly in the README.
- **No real-time collaboration** — concurrent editing is last-write-wins. No
  live cursors, no CRDT. Sequential shared editing works correctly. This is the
  one place the app can lose work, and it is documented rather than hidden.
- **No comments or suggestion mode.**
- **No `.docx` import** — reliable DOCX parsing would have cost the sharing
  model.
- **Markdown import is a subset** — no tables, links, images or code blocks.
- **No pagination; search is client-side** — fine at demo scale.
- **Accessibility reasoned about, not audited** — focus styles, ARIA labels,
  `aria-pressed` toolbar toggles and keyboard dialog dismissal are in place, but
  no axe run or screen-reader pass.

## What I would build next, in another 2–4 hours

1. Optimistic concurrency on save (`409` on a stale `updated_at`) — closes the
   lost-work gap, ~45 minutes
2. Real authentication behind the existing authorization layer
3. Server-side search and pagination
4. Presence indicators before attempting true co-editing
5. Export to Markdown and PDF, which the stored JSON tree already enables

---

## Before submitting — checklist

- [x] Deploy to Vercel and set `DATABASE_URL`
- [x] Verify the deployed build: pages, auth matrix, uploads and validation all checked against the live URL
- [x] Paste the live URL into this file and into `README.md`
- [ ] Clean the demo workspace — no scratch documents on camera
- [ ] Record the 3–5 minute walkthrough (`WALKTHROUGH_SCRIPT.md`)
- [ ] Upload the video, set it to unlisted or public, and test the link signed out
- [ ] Paste the video URL into this file
- [ ] Upload source code + all five Markdown files to one Google Drive folder
- [ ] Set the Drive folder to **Anyone with the link can view**, and test it in a
      private window
- [ ] Paste the Drive folder link and the video link into the assignment form
