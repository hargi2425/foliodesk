# Walkthrough script (3–5 minutes)

Plain English, written to be spoken. Stage directions are in *italics* — do the
action, then say the line.

**Before you record**
- Dev server running, or the deployed URL open
- Signed in as **Alex Rivera** in the demo switcher
- Only the two real documents in the workspace — no "Untitled document" or
  "test" leftovers
- Browser zoom 100%, one tab, no bookmarks bar
- Close the Next.js dev overlay badge if it is in shot

---

### 1 · Opening (~20s)

*Dashboard on screen.*

> Hi, I'm Hargi. This is FolioDesk, the document workspace I built for this
> assignment.
>
> The brief said not to clone Google Docs, but to ship the strongest working
> slice in the time. So I picked three things to do properly — editing that
> persists, file import, and a sharing model that's actually enforced on the
> server — and I left everything else out on purpose. I'll show you the product
> first, then tell you what I cut and why.

---

### 2 · The workspace (~25s)

*Point at the sidebar, then the cards.*

> This is Alex's workspace. Documents he owns, documents shared with him, and
> search by title.
>
> Down here is a demo account switcher. Authentication is simulated — I'll come
> back to that, because it's a deliberate decision and I want to be clear about
> what it does and doesn't mean.

*Click **New document**.*

---

### 3 · Editing and autosave (~45s)

*The blank editor opens.*

> New document. The editor is Tiptap, so this is a real document model, not a
> contentEditable div I patched together.

*Type a line. Select it. Click **H2**.*

> Headings…

*Press Ctrl+B, type a few bold words, Ctrl+B again. Then click the bullet-list
button and type two items.*

> …bold, italic, underline, bulleted and numbered lists. Undo and redo. Word
> count over here.

*Point at the save indicator.*

> And this is the bit I'd call out. It says "Saving", then "All changes saved".
> That's debounced — it waits about a second after you stop typing.
>
> The detail worth mentioning: saves can finish out of order. If a slow request
> lands after a fast one, a naive implementation would say "saved" while your
> newest text is still only in the browser. So every keystroke bumps a counter,
> and a save only reports success if nothing newer happened while it was in
> flight. It never tells you your work is safe when it isn't.

*Rename the title in the header.*

> Title renames in place, same autosave.

*Reload the page.*

> And after a full refresh, the formatting is still exactly there. That's
> because I store Tiptap's JSON tree in a Postgres jsonb column rather than
> flattening it to HTML — so it round-trips exactly.

---

### 4 · File import (~25s)

*Back to the workspace. Click **Import file**, choose a `.md` file.*

> Import takes a .txt or .md file, up to one megabyte, and turns it into a new
> document. The title comes from the filename.
>
> Markdown headings and lists come through as real headings and lists, not as
> literal hashes and dashes.
>
> One thing I was careful about: uploaded text only ever goes into text nodes.
> Nothing gets parsed as markup. If you upload a file with a script tag in it,
> you see a script tag as text. There's a test for that.

---

### 5 · Sharing — the main event (~70s)

*Open **Welcome to FolioDesk**. Click **Share**.*

> Here's the part I spent the most time on.
>
> Every document has one owner. The owner can give someone view or edit access,
> and take it away again.

*Give **Sam** edit access. Close the dialog. Switch the demo account to **Sam**.*

> Now I'm Sam.

*Click **Shared with me**.*

> The document shows up under "Shared with me", labelled "Can edit", with Alex
> as the owner.

*Open it. Point at the header.*

> Notice there's no Share button and no delete — Sam isn't the owner.

*Type a sentence. Wait for "All changes saved". Switch back to **Alex**. Reload.*

> Sam's edit is there.
>
> But hiding buttons isn't security. Every single read and write re-checks
> access against the database. If Sam sent a request directly, bypassing the
> UI entirely, it's rejected the same way.
>
> And one more detail — an unauthorised user gets a 404, not a 403. A 403 would
> confirm that a document with that ID exists and belongs to someone. A 404
> tells them nothing.

*Open Share, click **Remove** next to Sam. Switch to **Sam**.*

> Access revoked. It's gone from his workspace…

*Paste the document URL directly.*

> …and the direct link gives him nothing.

---

### 6 · Under the hood (~35s)

> Quickly, how it's built.
>
> Next.js App Router, so the UI and the API are one deployable unit. PostgreSQL
> with plain SQL — three tables, no ORM, because at this size an ORM is a thing
> to explain rather than a thing that helps.
>
> All the authorization goes through one function called `getAccess`. One query,
> one answer: owner, edit, view, or nothing. Every route calls it before doing
> anything. There's one place to read, and one place to get it wrong.
>
> Two rules live in the database rather than in TypeScript: you can't be granted
> access to the same document twice, and an owner can't be recorded as their own
> collaborator. Those are a unique constraint and a trigger, so they hold no
> matter what code reaches the table.

---

### 7 · What I cut, and why (~35s)

> What I deliberately didn't build.
>
> No real authentication. Three seeded users and a switcher, so you can test
> sharing without signing up. Swapping that for real sessions is one function —
> the authorization layer underneath doesn't change, which was the point of
> putting it where it is.
>
> No real-time collaboration. Two people editing at once is last-write-wins. I'm
> saying that out loud rather than implying otherwise, because it's the one way
> this app can currently lose someone's work. Sequential shared editing — what I
> just showed you — works correctly.
>
> No .docx import, no comments, no version history. Doing those badly would have
> cost me the sharing model, and that was the more interesting problem.
>
> With another few hours, the first thing I'd add is optimistic concurrency —
> send the timestamp you loaded, reject the write if the row moved on, tell the
> user to reload. About forty-five minutes, and it closes that gap.

---

### 8 · AI, and closing (~30s)

> On AI — I used Claude throughout, and I'd rather be specific than vague about
> it.
>
> It was fastest at scaffolding, the toolbar, and the SQL. It was wrong twice in
> ways that mattered, and both times the code looked right and type-checked
> clean. One was a missing jsonb cast that broke document creation and import —
> a test caught that. The other was a Markdown parser that failed on files
> ending in a newline, which my own unit test missed because I'd written the
> test against the implementation instead of against a real file.
>
> So the thing I actually did, repeatedly, was refuse to move on from a feature
> until I'd watched it work against the real database. Twelve tests pass, lint
> and the production build are clean, and every flow I just showed you I ran
> myself before recording this.
>
> That's FolioDesk. Thanks for watching.

---

## Timing

| Section | Target |
|---|---|
| Opening | 0:20 |
| Workspace | 0:25 |
| Editing and autosave | 0:45 |
| Import | 0:25 |
| Sharing | 1:10 |
| Under the hood | 0:35 |
| Scope cuts | 0:35 |
| AI and closing | 0:30 |
| **Total** | **~4:25** |

If you are running long, cut *Under the hood* to two sentences — it is the one
section that is also written down in ARCHITECTURE.md.

---

## Recording tips

- Do one unrehearsed pass to find the rhythm, then record the real one.
- Speak while clicking, not after. Dead air reads as hesitation.
- Do not re-record for small stumbles. A natural take beats a polished one.
- If something breaks on camera, say what you expected and move on — that reads
  as competence, not failure.
