# FolioDesk — architecture note

A short tour of how the app is put together, what I chose to build, and what I
deliberately left out.

---

## The shape of it

```
Browser (React, Tiptap)
   │  fetch() with JSON
   ▼
Next.js Route Handlers  ──►  getAccess()  ──►  PostgreSQL
   /api/session                (one place             foliodesk schema
   /api/users                   decides who            users
   /api/documents               may do what)           documents
   /api/documents/[id]                                 document_shares
   /api/documents/[id]/shares
   /api/documents/import
```

One Next.js app serves both the UI and the API. The browser never talks to the
database; every read and write goes through a route handler that resolves the
caller and checks their access first.

### Why a client-rendered dashboard

Both pages are client components that fetch from the app's own API, rather than
server components reading the database directly. One data path is easier to
reason about and to test: the API is the only way into the data, so the
authorization rules cannot be accidentally bypassed by a server component that
forgets to check. The cost is an extra round trip on first load, which is
covered by a visible loading state.

Next 16's Cache Components prerendering is turned off in `next.config.ts` for
the same reason — every page here depends on the active user and on live rows,
so there is nothing useful to cache, and leaving it on blocked the routes.

---

## Database

Three tables, in a dedicated `foliodesk` schema so the app can share a database
with unrelated applications.

```sql
users
  id          uuid  pk
  name        text
  email       text  unique
  role_title  text
  accent      text
  created_at  timestamptz

documents
  id          uuid  pk
  title       text
  content     jsonb              -- Tiptap document tree
  owner_id    uuid  → users(id)  on delete cascade
  created_at  timestamptz
  updated_at  timestamptz        -- maintained by trigger

document_shares
  id          uuid  pk
  document_id uuid  → documents(id)  on delete cascade
  user_id     uuid  → users(id)      on delete cascade
  permission  text  check in ('view','edit')
  created_at  timestamptz
  unique (document_id, user_id)

document_versions
  id          uuid  pk
  document_id uuid  → documents(id)  on delete cascade
  title       text
  content     jsonb
  word_count  integer
  saved_by    uuid  → users(id)  on delete set null
  created_at  timestamptz
```

Indexes on `documents(owner_id)`, `documents(updated_at desc)`,
`document_shares(user_id)`, `document_shares(document_id)` and
`document_versions(document_id, created_at desc)` — the columns the workspace
query, the access check and the history list actually filter and sort on.

`document_versions.saved_by` is `on delete set null` rather than `cascade`: if a
user is removed, the history of what happened to a document should survive them.
The entry simply stops naming an author.

**Two invariants are enforced by the database, not by application code:**

1. `unique (document_id, user_id)` means a user cannot be granted access to the
   same document twice. Sharing again updates the existing grant
   (`on conflict … do update`) instead of creating a duplicate.
2. A trigger rejects any attempt to record a document's owner as a collaborator
   on it. Ownership and collaboration are different things; letting them overlap
   would make "who has access" ambiguous.

I put these in the schema rather than in TypeScript because a constraint holds
no matter which code path reaches the table — including the seed script, a
future background job, or someone at a `psql` prompt.

---

## Ownership and sharing

All authorization funnels through one function:

```ts
// src/lib/documents.ts
getAccess(documentId, userId): "owner" | "edit" | "view" | null
```

A single query joins the document to any share row for that user and returns
what they may do. Every route handler calls it before touching anything:

| Operation | Required access |
|---|---|
| Read a document | any non-null |
| Update title or content | `owner` or `edit` |
| Delete | `owner` |
| List collaborators | any non-null |
| Grant or revoke access | `owner` |

**No access returns `404`, not `403`.** Telling an unauthorized user "forbidden"
would confirm that a document with that id exists and belongs to someone. `404`
tells them nothing.

The UI also hides the Share and Delete buttons from non-owners, but that is
cosmetic. The server does not trust it — a direct `PATCH` from a user with no
grant is rejected regardless of what the UI is showing.

---

## Persistence of editor content

Tiptap keeps the document as a ProseMirror node tree. We store that tree
verbatim as `jsonb`:

```json
{ "type": "doc", "content": [
    { "type": "heading", "attrs": { "level": 2 },
      "content": [ { "type": "text", "text": "Objectives" } ] },
    { "type": "paragraph",
      "content": [ { "type": "text", "marks": [{ "type": "bold" }],
                     "text": "shared" } ] }
] }
```

Storing the tree rather than HTML means formatting survives a round trip
exactly — no re-parsing, no sanitising on the way out, and no chance that
serialising to HTML and back quietly changes the document. It also makes future
work (version diffing, server-side export, collaborative merging) tractable,
because the structure is still there.

The payload is validated with Zod on the way in: it must be `{ type: "doc" }`
with an optional array of children. That is loose enough to survive a Tiptap
upgrade and strict enough that a malformed body cannot corrupt a row.

---

## Autosave

Typing schedules a save 900 ms later; each keystroke resets the timer. Anything
still pending is flushed when the tab is hidden or closed.

The part worth calling out is the **stale-response guard**. A naive
implementation sets "All changes saved" whenever a request resolves — which is
wrong, because requests can resolve out of order. If a slow save finishes after
a fast one, the user sees "saved" while their newest text is still only in the
browser.

So a monotonic `revision` counter is bumped on every keystroke. A save captures
the counter before it starts, and when it resolves:

```ts
if (attempt !== revision.current) return;   // newer edits exist; stay "Saving…"
setState("saved");
```

The indicator therefore only ever claims "saved" when what is on screen is what
is in the database. Failures surface as *Save failed — retry* with a working
retry button, rather than failing silently.

---

## Version history

The optional stretch item, chosen because the decision to store Tiptap's JSON
tree rather than HTML is what makes it cheap — a version is just another row
holding the same shape.

**The snapshot is taken before the write, not after.** This was the one thing
testing changed. The first version snapshotted the *incoming* edit, which looks
equivalent and is not: when Alex writes a draft and Priya then replaces it,
Alex's draft is the state worth keeping, and snapshotting Priya's text instead
loses exactly the work a history is supposed to protect. `snapshotBeforeUpdate()`
now captures the state about to be overwritten and credits it to whoever last
wrote it. Restoring follows the same rule.

**What gets snapshotted, and when.** Autosave fires about once a second while
someone types. Snapshotting every save would bury the useful history in noise
and grow the table without bound, so a checkpoint rule applies:

- when a document is created or imported — so history is complete from birth
- whenever a **different person** saves — "who changed this" is the question
  history is usually asked, so a change of author always earns its own entry
- otherwise at most **once every two minutes**, which collapses a burst of
  typing into a single entry

The `PATCH` response returns `snapshotted: true | false` rather than leaving the
client to guess.

**Restoring is itself undoable.** Before overwriting, the restore route saves
the *current* state as a new version. Without that, restoring an old version
would silently destroy the newest one — which is exactly the failure a history
feature is supposed to prevent.

**Access.** Anyone who can read the document can read its history and preview a
version. Restoring is a write, so it requires `owner` or `edit`; a view-only
user gets `403`. A version id is always scoped to its document in the query, so
a valid id from one document cannot be read through another document's URL.

**What this is not.** It is a checkpoint log, not a diff engine. There is no
per-change attribution inside a version and no visual diff between two of them.
Both are tractable on top of the stored tree; neither was worth the time here.

---

## API design

Plain REST over JSON. Honest status codes, because the client branches on them:

| Code | When |
|---|---|
| `200` / `201` | Success |
| `400` | Zod validation failed — the body lists the offending fields |
| `401` | No demo user could be resolved (database not seeded) |
| `403` | Authenticated, has access, but not enough of it (view-only writing; non-owner sharing) |
| `404` | No access, or no such document |
| `413` | Upload over 1 MB |
| `415` | Unsupported file type |
| `422` | Empty file |
| `500` | Unhandled — logged server-side, generic message to the client |

Version history adds `GET /api/documents/[id]/versions`,
`GET …/versions/[versionId]` and `POST …/versions/[versionId]/restore`.

Errors never leak database internals. `handleError()` in `src/lib/http.ts`
turns a `ZodError` into a field-level `400` and anything else into a logged
`500`.

---

## File import

`.txt` and `.md` only, 1 MB maximum, empty files rejected. The converter in
`src/lib/import-text.ts` splits on blank lines and recognises headings and
lists in Markdown mode.

The security property matters more than the feature: input is only ever placed
into Tiptap **text nodes**. Nothing is parsed as HTML and nothing is rendered
with `dangerouslySetInnerHTML`, so an uploaded file containing `<script>` is
stored and displayed as those literal characters. There is a test asserting
exactly that.

---

## Why this stack

- **Next.js App Router** — UI and API in one deployable unit. For a four-hour
  build, not wiring a separate backend is an hour saved for free.
- **Tiptap over a hand-rolled `contentEditable`** — `contentEditable` looks like
  a shortcut and then costs a day on selection, nesting and undo. Tiptap gives a
  correct document model immediately, and its JSON output is what makes the
  persistence story clean.
- **Raw SQL over an ORM** — three tables and one interesting join. An ORM would
  add a schema language, a migration tool and a query builder to explain, for no
  gain at this size. The queries in `src/lib/documents.ts` are the whole data
  layer and read like what they do.
- **PostgreSQL over SQLite or a file store** — the app has to be deployable
  somewhere reviewers can reach, and serverless functions have no durable local
  disk. Postgres also gives the unique constraint and trigger the sharing model
  leans on.

---

## Prioritisation and tradeoffs

With four hours including documentation and a video, I ranked the work by what
a reviewer could not verify any other way:

1. **Sharing and authorization** — the only genuinely interesting problem in the
   brief, and the easiest to get subtly wrong. Built first, tested most.
2. **Editing and persistence** — the product is pointless if formatting does not
   survive a refresh.
3. **Import** — smallest of the three required capabilities, so it was scoped to
   the two formats that can be done properly rather than three done badly.
4. **Everything else** — polish, states, accessibility.

What that bought, and what it cost:

| Decision | Gained | Gave up |
|---|---|---|
| Simulated users instead of real auth | ~60–90 minutes, and reviewers test sharing with no signup | A production security story |
| Tiptap instead of hand-rolled editing | A correct editor in ~30 minutes | A dependency |
| Raw SQL instead of an ORM | No migration tooling to explain | Compile-time query typing |
| `.txt`/`.md` only | Both formats work properly | `.docx` |
| History as checkpoints, not every save | A readable history, bounded storage | Keystroke-level granularity |
| Client-rendered pages | One data path, one place to authorize | An extra round trip on load |
| Last-write-wins | Shipped sharing at all | Concurrent editing |

---

## Deliberately out of scope

Real-time collaborative cursors, WebSocket or CRDT sync, comments, suggestion
mode, visual diffs between versions, `.docx` import, an AI writing assistant,
production authentication, billing, and admin tooling.

A smaller product that is correct and explainable is worth more here than a
larger one that half-works.

---

## What I would build next, with another 2–4 hours

1. **Make concurrent editing safe.** Today the second writer silently wins. The
   cheap, honest fix is optimistic concurrency: send the `updated_at` the client
   loaded, reject the write with `409` if the row moved on, and show "this
   document changed — reload". That is maybe 45 minutes and removes the only
   way the app can currently lose someone's work.
2. **Real authentication.** Swap `getCurrentUser()` for a session lookup. The
   authorization layer underneath it does not change at all — which was the
   point of putting it where it is.
3. **Server-side search and pagination**, once the list outgrows one screen.
4. **Live presence**, via Postgres `LISTEN/NOTIFY` or a hosted realtime channel:
   show who else has the document open before attempting true co-editing.
5. **Export to Markdown and PDF**, which the stored JSON tree already makes
   straightforward.
