"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  FileText,
  FolderOpen,
  Plus,
  Search,
  Upload,
  Users2,
} from "lucide-react";
import { api, ApiError } from "@/lib/client-api";
import type { DocumentSummary, User } from "@/lib/types";
import { ALLOWED_UPLOAD_EXTENSIONS } from "@/lib/validation";
import { UserSwitcher } from "@/components/UserSwitcher";
import { Avatar, Button, cx, EmptyState, ErrorNote, Spinner } from "@/components/ui";

type Filter = "mine" | "shared";

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function DashboardPage() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);

  const [user, setUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [filter, setFilter] = useState<Filter>("mine");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [session, userList, docs] = await Promise.all([
        api.session(),
        api.users(),
        api.documents(),
      ]);
      setError(null);
      setUser(session.user);
      setUsers(userList.users);
      setDocuments(docs.documents);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not reach the server. Is the database configured?",
      );
      setDocuments([]);
    }
  }, []);

  // The initial fetch runs in an async callback rather than directly in the
  // effect body, so no state is set during the effect's synchronous pass.
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  const visible = useMemo(() => {
    if (!documents) return [];
    const term = search.trim().toLowerCase();
    return documents
      .filter((doc) => (filter === "mine" ? doc.access === "owner" : doc.access !== "owner"))
      .filter((doc) => (term ? doc.title.toLowerCase().includes(term) : true));
  }, [documents, filter, search]);

  const ownedCount = documents?.filter((d) => d.access === "owner").length ?? 0;
  const sharedCount = documents?.filter((d) => d.access !== "owner").length ?? 0;

  async function createDocument() {
    setCreating(true);
    setError(null);
    try {
      const { document } = await api.createDocument();
      router.push(`/doc/${document.id}`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not create the document");
      setCreating(false);
    }
  }

  async function importFile(file: File) {
    setImporting(true);
    setError(null);
    try {
      const { document } = await api.importFile(file);
      router.push(`/doc/${document.id}`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not import that file");
      setImporting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* ---------- Sidebar ---------- */}
      <aside className="flex shrink-0 flex-col gap-5 border-b border-line bg-workspace-raised px-5 py-5 lg:w-64 lg:border-b-0 lg:border-r lg:py-6">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-sm font-bold text-white">
            F
          </span>
          <span>
            <span className="block text-sm font-semibold tracking-tight text-ink-900">
              FolioDesk
            </span>
            <span className="block text-[11px] text-ink-500">Shared document workspace</span>
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <Button variant="primary" onClick={createDocument} busy={creating}>
            <Plus aria-hidden className="size-4" />
            New document
          </Button>
          <Button
            onClick={() => fileInput.current?.click()}
            busy={importing}
            title={`Import ${ALLOWED_UPLOAD_EXTENSIONS.join(" or ")} (max 1 MB)`}
          >
            <Upload aria-hidden className="size-4" />
            Import file
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".txt,.md,text/plain,text/markdown"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void importFile(file);
            }}
          />
          <p className="text-[11px] leading-relaxed text-ink-500">
            Supported: .txt and .md, up to 1 MB.
          </p>
        </div>

        <nav className="flex gap-1 lg:flex-col" aria-label="Document filters">
          {([
            { key: "mine", label: "My documents", icon: FolderOpen, count: ownedCount },
            { key: "shared", label: "Shared with me", icon: Users2, count: sharedCount },
          ] as const).map(({ key, label, icon: Icon, count }) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              aria-current={filter === key}
              className={cx(
                "flex flex-1 items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors lg:flex-none",
                filter === key
                  ? "bg-accent-soft text-accent"
                  : "text-ink-700 hover:bg-workspace",
              )}
            >
              <Icon aria-hidden className="size-4 shrink-0" />
              <span className="flex-1 text-left">{label}</span>
              <span className="text-[11px] tabular-nums text-ink-500">{count}</span>
            </button>
          ))}
        </nav>

        <div className="mt-auto hidden lg:block">
          {user && <UserSwitcher current={user} users={users} onSwitched={() => void load()} />}
        </div>
      </aside>

      {/* ---------- Main ---------- */}
      <main className="flex-1 px-5 py-6 sm:px-8 lg:px-10 lg:py-9">
        <div className="mx-auto max-w-5xl">
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              {user && (
                <p className="text-[13px] text-ink-500">Good to see you, {user.name.split(" ")[0]}</p>
              )}
              <h1 className="mt-0.5 text-[28px] font-semibold tracking-tight text-ink-900">
                {filter === "mine" ? "Your documents" : "Shared with you"}
              </h1>
              <p className="mt-1 text-sm text-ink-500">
                {filter === "mine"
                  ? "Create, edit, import and share work from one focused space."
                  : "Documents other people have given you access to."}
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                aria-hidden
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-300"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by title"
                aria-label="Search documents by title"
                className="h-9.5 w-full rounded-lg border border-line-strong bg-canvas pl-9 pr-3 text-sm text-ink-900 placeholder:text-ink-300"
              />
            </div>
          </header>

          <div className="mt-6 lg:hidden">
            {user && <UserSwitcher current={user} users={users} onSwitched={() => void load()} />}
          </div>

          {error && <div className="mt-6"><ErrorNote>{error}</ErrorNote></div>}

          <div className="mt-6">
            {documents === null ? (
              <div className="py-16">
                <Spinner label="Loading your workspace…" />
              </div>
            ) : visible.length === 0 ? (
              <EmptyState
                icon={<FileText aria-hidden className="size-8" />}
                title={
                  search.trim()
                    ? "No documents match that search"
                    : filter === "mine"
                      ? "No documents yet"
                      : "Nothing shared with you yet"
                }
                body={
                  search.trim()
                    ? "Try a different title, or clear the search box."
                    : filter === "mine"
                      ? "Start a blank document, or import a .txt or .md file to get going."
                      : "When a teammate shares a document with you it will appear here."
                }
                action={
                  filter === "mine" && !search.trim() ? (
                    <Button variant="primary" onClick={createDocument} busy={creating}>
                      <Plus aria-hidden className="size-4" />
                      New document
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {visible.map((doc) => (
                  <li key={doc.id}>
                    <Link
                      href={`/doc/${doc.id}`}
                      className="flex h-full flex-col gap-3 rounded-xl border border-line bg-canvas p-4 transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-sm"
                    >
                      <FileText aria-hidden className="size-5 text-ink-300" />
                      <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink-900">
                        {doc.title}
                      </span>
                      <span className="mt-auto flex items-center gap-2 text-[12px] text-ink-500">
                        <Avatar name={doc.owner_name} accent="indigo" size={20} />
                        <span className="truncate">
                          {doc.access === "owner" ? "Owned by you" : doc.owner_name}
                        </span>
                        <span aria-hidden>·</span>
                        <span className="shrink-0">{relativeTime(doc.updated_at)}</span>
                      </span>
                      {doc.access !== "owner" && (
                        <span className="w-fit rounded-md bg-workspace px-1.5 py-0.5 text-[11px] font-medium text-ink-500">
                          {doc.access === "edit" ? "Can edit" : "View only"}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
