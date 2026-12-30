# FolioDesk

A lightweight collaborative document workspace: create, format, import and share
documents with your team from one focused space.

Built as a four-hour take-home. The goal was not to clone Google Docs, but to
ship a narrow slice of it that actually works end to end — a real editor, real
persistence, and a sharing model that is enforced on the server.

**Live demo:** <https://foliodesk-eight.vercel.app>

No signup needed — pick a demo account in the sidebar. See
[Demo accounts](#demo-accounts) for a one-minute tour of the sharing flow.

---

## What it does

**Workspace**
- Create a blank document, or import a `.txt` / `.md` file as a new document
- Rename documents inline
- "My documents" and "Shared with me" as separate views, with counts
- Search by title
- Every document shows its owner and when it last changed
- Loading, empty and error states throughout

**Editor**
- Rich text via [Tiptap](https://tiptap.dev): **bold**, *italic*, underline,
  headings 1–3, bulleted and numbered lists
- Undo / redo, plus the usual keyboard shortcuts (`Ctrl/Cmd+B`, `+I`, `+U`, `+Z`)
- Live word count
- Debounced autosave with an honest status: *Saving… / All changes saved /
  Save failed — retry*
- Editable document title

**Sharing**
- Every document has exactly one owner
- The owner grants another user **view** or **edit** access, and can revoke it
- Shared users see the document under "Shared with me", labelled with their
  permission
- A user with no grant cannot read or write the document — the API returns
  `404`, so it never confirms that someone else's document exists

**Version history** *(the optional stretch item)*
- A snapshot is taken when a document is created, when a different person edits
  it, and at most once every two minutes while one person is typing
- Side panel lists every version with who saved it, when, and its word count
- Click any version to preview it read-only
- Restore it — and restoring first saves the current state, so it is undoable
- Viewers can read history; only owners and editors can restore

**Persistence**
- PostgreSQL. Documents survive refresh, reopening and switching users
- Editor content is stored as Tiptap's structured JSON (`jsonb`), so formatting
  round-trips exactly rather than being flattened to HTML or plain text

---

## Demo accounts

Authentication is **simulated**. Rather than make reviewers register, the app
seeds three users and offers a switcher in the bottom-left of the sidebar,
labelled *Demo accounts · simulated sign-in*.

| Name | Email | Role |
|---|---|---|
| Alex Rivera | `alex@foliodesk.dev` | Product Lead |
| Priya Nair | `priya@foliodesk.dev` | Engineering Manager |
| Sam Okafor | `sam@foliodesk.dev` | Design Partner |

No passwords. Switching sets a cookie holding the chosen user's id.

**To review the sharing flow end to end:**
1. As **Alex**, open *Welcome to FolioDesk* and press **Share**
2. Give **Sam** edit access, then close the dialog
3. Switch to **Sam** in the sidebar, open **Shared with me**, open the document
   and type something — note that Sam has no Share or Delete button
4. Switch back to **Alex** and reload: Sam's edit is there
5. Press **Share** → **Remove** next to Sam
6. Switch to **Sam** again: the document is gone from his workspace, and opening
   its URL directly shows *Document unavailable*

> **Security boundary, stated plainly.** The demo switcher is a convenience, not
> a security control — anyone can set the cookie by hand. What *is* real is the
> authorization layer: every document read, write, share and revoke re-checks the
> caller's access against the database before doing anything. Replacing
> `getCurrentUser()` in `src/lib/session.ts` with a real session lookup is the
> only change production authentication would require.

---

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 16 (App Router) | One repo for UI and API, deploys to Vercel unchanged |
| Language | TypeScript, strict | — |
| Editor | Tiptap 3 | Gives a correct ProseMirror document model, not a `contentEditable` div |
| Styling | Tailwind CSS 4 | Design tokens live in `globals.css` under `@theme` |
| Database | PostgreSQL via `pg` | Plain SQL in one query module; no ORM to learn or explain |
| Validation | Zod | Every request body and id is parsed before it reaches the database |
| Tests | Vitest | Integration tests against the real schema |
| Icons | Lucide | — |

---

## Running it locally

**Prerequisites:** Node 20+ and a PostgreSQL database (local, Neon, Supabase,
Render — anything that speaks Postgres).

```bash
git clone <this repo>
cd foliodesk
npm install

cp .env.example .env.local
# then put your connection string in DATABASE_URL

npm run db:setup     # creates the schema and seeds the three demo users
npm run dev          # http://localhost:3000
```

### Environment variables

| Name | Required | Example |
|---|---|---|
| `DATABASE_URL` | yes | `postgresql://user:pass@host:5432/db?sslmode=require` |

The app fails fast with a readable message if it is missing, rather than
erroring deep inside a query.

### Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run db:setup` | Apply `db/schema.sql` then `db/seed.sql`. Idempotent — safe to re-run |
| `npm test` | Vitest suite (needs `DATABASE_URL`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |

### Database isolation

Everything lives in a dedicated `foliodesk` schema rather than `public`, so the
app can share a database with unrelated applications without colliding with
their tables. The connection pool pins `search_path` on every connection.

---

## Supported uploads

| | |
|---|---|
| Formats | `.txt`, `.md` |
| Maximum size | 1 MB |
| Empty files | Rejected |
| Title | Taken from the filename |

Markdown import understands headings (`#`, `##`, `###`), bulleted lists
(`-`, `*`, `+`), numbered lists and paragraphs. It is a deliberately small
subset, not a full Markdown parser.

Uploaded text is only ever placed into text nodes, never parsed as markup — a
file containing `<script>` is stored and displayed as those literal characters.

---

## Tests

```bash
npm test
```

17 tests, all passing. They run against the real schema, creating their own
isolated users and documents and removing them afterwards, because the behaviour
worth testing here is the SQL-backed access control itself rather than a mock of
it.

They cover: owner access, denial for an unrelated user, granted permissions,
duplicate shares collapsing into one grant, the database refusing to record an
owner as their own collaborator, revocation taking effect, the owned/shared/
hidden split in the document list, the text import rules including the
HTML-as-text guarantee, and the version-history rules — word counting, a typing
burst collapsing into one snapshot, a second editor always getting their own,
a version id not leaking across documents, and history being removed with its
document.

---

## Deploying

The app is a standard Next.js project and deploys to Vercel with no changes.

1. Push the repository to GitHub
2. Import it at [vercel.com/new](https://vercel.com/new)
3. Add `DATABASE_URL` as an environment variable (Production, Preview, Development)
4. Deploy, then run `npm run db:setup` once against the same database

Use a hosted Postgres (Neon, Supabase, Render) — a database on `localhost` is
not reachable from Vercel.

---

## Known limitations

These are deliberate scope cuts for a four-hour build, not oversights.

- **No real authentication.** Simulated users only, as described above.
- **No real-time collaboration.** Two people editing the same document at the
  same time is last-write-wins: whoever saves last overwrites the other. There
  are no live cursors and no operational transform or CRDT merge. Sequential
  shared editing — the flow in the demo steps — works correctly.
- **No comments or suggestion mode.**
- **No `.docx` import.** Reliable DOCX parsing is a day of work on its own and
  would have cost the sharing model.
- **Markdown import is a subset** — no tables, links, images, code blocks or
  inline emphasis.
- **Documents are not paginated.** The list loads every document the user can
  see; fine for a demo workspace, not for thousands of documents.
- **Search is client-side**, filtering the already-loaded list by title.
