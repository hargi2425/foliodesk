# AI workflow note

> The brief asks how I actually used AI, not how much. This is the honest
> account: where it saved me real time, where its first answer was wrong, and
> how I checked that the thing works rather than assuming it does.

---

## Tools used

**Claude (Claude Code)** in a terminal with file, shell and browser access, for
the whole build. Nothing else.

I used it as a pair I could delegate typing to, not as an oracle. I set the
scope and the priorities, it produced code, and I verified everything against
running software before believing any of it.

---

## Where AI genuinely sped things up

**Reconnaissance before writing code.** Other candidates' public submissions for
this assignment are on GitHub and YouTube. Before the timer started, I had
Claude find and summarise them. That told me the shape of the expected product —
a document workspace with import and sharing — so I spent my first fifteen
minutes on schema and scope instead of on interpreting the brief.

**Scaffolding and boilerplate.** Project setup, the Tailwind design tokens, the
toolbar's twenty near-identical button definitions, the API client wrapper, the
share modal's markup. This is the work where there is one obvious right answer
and typing it is the only cost. Probably an hour saved.

**SQL I would have had to look up.** The workspace query — joining documents to
shares and projecting a single `access` column that is `'owner'` for owned rows
and the granted permission otherwise — came out right first time. So did the
`on conflict … do update` upsert for re-sharing.

**Verification itself.** The fastest thing in the whole build was asking it to
run the authorization matrix as `curl` calls — three users against four
endpoints — and print the status codes. That took seconds and is what actually
convinced me the access rules hold.

---

## Decisions I made, not the model

- **Plain PostgreSQL rather than a managed-service SDK.** The first approach
  reached for a hosted database connector. I rejected it: I wanted the data
  layer to be SQL I can read and explain in an interview, and a connection
  string anyone can point at their own database.
- **Scope order.** Sharing and authorization first, import last. The model would
  have happily built features in brief order; I wanted the risky part done while
  I still had time to fix it.
- **Simulated users instead of real auth**, and saying so plainly in the README
  rather than dressing it up.
- **`404` instead of `403`** for a user with no access, so the API never
  confirms that someone else's document exists.
- **Putting the two sharing invariants in the database** as a unique constraint
  and a trigger, rather than in TypeScript.
- **Cutting `.docx` import** and writing down why.

---

## AI output I changed or threw away

**Schema placement — rejected.** The first schema created `users`, `documents`
and `document_shares` in `public`. Applying it failed:
`foreign key constraint "document_shares_document_id_fkey" cannot be implemented`.
Inspecting the database showed why — it already contained an unrelated
application's `documents` table with a `text` primary key, and
`create table if not exists` had silently skipped mine. I moved everything into
a dedicated `foliodesk` schema and pinned `search_path` on the pool. **Lesson
the model did not supply: `if not exists` is not idempotency, it is a silent
skip.**

**`coalesce($3, $4)` — bug, caught by a test.** `createDocument` passed JSON
strings into a `jsonb` column without a cast. Postgres refused:
`column "content" is of type jsonb but expression is of type text`. This broke
*both* "New document" and file import, and I would not have found it by clicking
around the seeded document. The fix was `$3::jsonb`. This is the clearest case
in the build of a test earning its keep.

**Markdown list detection — bug, caught by a live request.** The unit test for
list parsing passed. The real endpoint still returned a paragraph where a list
belonged. The difference: my test input had no trailing newline and a real file
does. The blank final line made `lines.every(isBullet)` false. I fixed the
parser to trim blank lines at both ends of a block **and added the trailing
newline case as a regression test**, because the original test had been written
against the implementation rather than against reality.

**Editor layout — caught by reading the code.** The first editor component
rendered the Tiptap surface as a sibling of the page's document canvas, so the
text would have appeared outside the white card. I restructured it to hand the
surface back through a `renderBody` prop.

**Lint fix — first attempt rejected.** `react-hooks/set-state-in-effect` flagged
the initial data load. The model's first fix added a `cancelled` flag that was
set, checked, and then ignored — dead code that passed the linter while meaning
nothing. I made it delete that and write the honest version: an async callback
so no state is set during the effect's synchronous pass, with a comment saying
why.

**Framework configuration — two rounds.** Next 16's Cache Components blocked the
document route; I only saw it because the page hung on "Opening document…" and
the browser console said so. Turning it off then broke the build, because
`partialPrefetching` depends on it. Both were found by running the thing, not by
reading the code.

---

## How I verified it

Nothing below is a claim about code I only read.

**Automated — `npm test`, 17 passing.** Integration tests against the real
schema, creating and removing their own fixtures. They cover owner access,
denial for an unrelated user, granted view/edit permissions, duplicate shares
collapsing into one grant, the database rejecting an owner as their own
collaborator, revocation, the owned/shared/hidden split in the document list,
the import rules including HTML-stored-as-text, and the version-history rules —
word counting, a typing burst collapsing into one snapshot, a change of editor
always earning its own, version ids not leaking across documents, and history
cascading away with its document.

**Automated — lint and build.** `npm run lint` clean, `npm run build` succeeds,
`tsc --noEmit` clean.

**Authorization matrix, by `curl`.** Real responses:

| Caller | Action | Result |
|---|---|---|
| Owner | read own document | `200`, `access: "owner"` |
| Shared user | read granted document | `200`, `access: "edit"` |
| Unrelated user | `GET` the document | `404` |
| Unrelated user | `PATCH` the document | `404` |
| Unrelated user | share the document | `404` |
| Unrelated user | list documents | `[]` |
| Owner | revoke the share | `200`, 0 collaborators |
| Revoked user | `GET` / `PATCH` | `404` / `404` |
| Owner | `PATCH` with empty title | `400` + field detail |
| Owner | `GET` a malformed id | `400` |

**Upload rejections, by `curl`.** `.pdf` → `415`; empty file → `422`;
1.55 MB file → `413` with the actual size in the message.

**Manual, in a browser.** Created a document, renamed it, applied a heading, a
bulleted list and bold, waited for *All changes saved*, reloaded the page and
confirmed every mark survived. Imported a `.md` file and checked the stored tree
was `heading / paragraph / bulletList` rather than three paragraphs. Shared with
a second user, switched accounts, confirmed the document appeared under *Shared
with me* labelled *Can edit* and that the Share and Delete buttons were absent
for the non-owner, edited it, switched back, and confirmed the edit was there.
Revoked access and confirmed the revoked user gets the *Document unavailable*
page. Checked the mobile layout at 375 px.

---

## What I did not verify, and limitations

- **Not deployed at the time of writing.** The README's deploy steps are
  standard but untested for this repository. I have not put a live URL in any
  document I have not actually loaded.
- **No automated test covers concurrent editing**, because the app does not
  handle it — last write wins. I checked this is true rather than assuming it,
  and said so in the README and the architecture note instead of hiding it.
- **No browser-level end-to-end suite.** The browser checks above were manual.
  With more time the sharing round trip is the obvious Playwright candidate.
- **Accessibility was reasoned about, not audited.** Focus styles, ARIA labels,
  `aria-pressed` on toolbar toggles, keyboard dismissal of dialogs and real
  button elements throughout — but I have not run axe or tested with a screen
  reader.

---

## What I would tell another engineer

The model was fastest at the parts I could check instantly and most dangerous at
the parts I could not. Both bugs that mattered — the `jsonb` cast and the
Markdown trailing newline — produced code that *looked* right and type-checked
cleanly. Neither a careful read nor the type system caught them. Running the
code did.

So the thing I actually did, over and over, was refuse to move on from a feature
until I had seen it work against the real database. That is the whole method.
