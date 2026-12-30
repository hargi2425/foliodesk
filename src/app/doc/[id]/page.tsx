"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, History, Share2, Trash2 } from "lucide-react";
import { api, ApiError } from "@/lib/client-api";
import type { DocumentRow, User } from "@/lib/types";
import { Editor } from "@/components/Editor";
import { HistoryPanel } from "@/components/HistoryPanel";
import { ShareModal } from "@/components/ShareModal";
import { Button, ErrorNote, Spinner } from "@/components/ui";

const TITLE_SAVE_DELAY_MS = 700;

export default function DocumentPage({ params }: PageProps<"/doc/[id]">) {
  const { id } = use(params as unknown as Promise<{ id: string }>);
  const router = useRouter();

  const [document, setDocument] = useState<DocumentRow | null>(null);
  const [access, setAccess] = useState<"owner" | "edit" | "view" | null>(null);
  const [owner, setOwner] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const titleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const [doc, userList] = await Promise.all([api.document(id), api.users()]);
        if (cancelled) return;
        setDocument(doc.document);
        setAccess(doc.access);
        setTitle(doc.document.title);
        setUsers(userList.users);
        setOwner(userList.users.find((u) => u.id === doc.document.owner_id) ?? null);
      } catch (caught) {
        if (cancelled) return;
        setLoadError(
          caught instanceof ApiError && caught.status === 404
            ? "This document does not exist, or you do not have access to it."
            : "Could not load this document.",
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id]);

  const readOnly = access === "view";

  const saveTitle = useCallback(
    async (next: string) => {
      const trimmed = next.trim();
      if (trimmed.length === 0) return;
      try {
        await api.updateDocument(id, { title: trimmed });
        setError(null);
      } catch (caught) {
        setError(caught instanceof ApiError ? caught.message : "Could not rename this document");
      }
    },
    [id],
  );

  function onTitleChange(next: string) {
    setTitle(next);
    if (readOnly) return;
    if (titleTimer.current) clearTimeout(titleTimer.current);
    titleTimer.current = setTimeout(() => void saveTitle(next), TITLE_SAVE_DELAY_MS);
  }

  async function removeDocument() {
    if (!window.confirm("Delete this document permanently? This cannot be undone.")) return;
    setDeleting(true);
    try {
      await api.deleteDocument(id);
      router.replace("/");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not delete this document");
      setDeleting(false);
    }
  }

  if (loadError) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-5 px-6 text-center">
        <h1 className="text-lg font-semibold text-ink-900">Document unavailable</h1>
        <p className="text-sm text-ink-500">{loadError}</p>
        <Link href="/">
          <Button variant="primary">
            <ArrowLeft aria-hidden className="size-4" />
            Back to workspace
          </Button>
        </Link>
      </main>
    );
  }

  if (!document) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Spinner label="Opening document…" />
      </main>
    );
  }

  return (
    <div className="min-h-screen">
      <Editor
        documentId={id}
        initialContent={document.content}
        readOnly={readOnly}
        renderHeader={({ toolbar, indicator, words }) => (
          <header className="sticky top-0 z-20 border-b border-line bg-workspace-raised/95 backdrop-blur">
            <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3 sm:px-8">
              <Link
                href="/"
                aria-label="Back to workspace"
                title="Back to workspace"
                className="rounded-md p-1.5 text-ink-500 transition-colors hover:bg-workspace hover:text-ink-900"
              >
                <ArrowLeft aria-hidden className="size-4" />
              </Link>

              <input
                value={title}
                onChange={(event) => onTitleChange(event.target.value)}
                readOnly={readOnly}
                aria-label="Document title"
                className="min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1 text-[15px] font-semibold text-ink-900 outline-none transition-colors hover:bg-workspace focus:bg-workspace read-only:hover:bg-transparent"
              />

              <div className="flex items-center gap-2">
                {indicator}
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Version history"
                  title="Version history"
                  onClick={() => setShowHistory(true)}
                >
                  <History aria-hidden className="size-3.5" />
                </Button>
                {access === "owner" && (
                  <>
                    <Button size="sm" onClick={() => setSharing(true)}>
                      <Share2 aria-hidden className="size-3.5" />
                      Share
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Delete document"
                      title="Delete document"
                      busy={deleting}
                      onClick={removeDocument}
                    >
                      <Trash2 aria-hidden className="size-3.5" />
                    </Button>
                  </>
                )}
              </div>

              <div className="flex w-full items-center justify-between gap-3 border-t border-line pt-2">
                {toolbar}
                <span className="shrink-0 text-[12px] tabular-nums text-ink-500">
                  {words} {words === 1 ? "word" : "words"}
                </span>
              </div>
            </div>
          </header>
        )}
        renderBody={(surface) => (
          <main className="mx-auto max-w-4xl px-5 pb-24 pt-8 sm:px-8">
            {error && (
              <div className="mb-4">
                <ErrorNote>{error}</ErrorNote>
              </div>
            )}
            {readOnly && (
              <p className="mb-5 rounded-lg border border-line bg-workspace-raised px-3 py-2 text-[13px] text-ink-500">
                You have view-only access to this document. Ask {owner?.name ?? "the owner"} for
                edit access to make changes.
              </p>
            )}
            <div className="rounded-2xl border border-line bg-canvas px-6 py-10 shadow-sm sm:px-12 sm:py-14">
              {surface}
            </div>
          </main>
        )}
      />

      {showHistory && (
        <HistoryPanel
          documentId={id}
          canRestore={access === "owner" || access === "edit"}
          onClose={() => setShowHistory(false)}
          // Tiptap holds the document in its own state, so the simplest honest
          // way to show restored content is to reload rather than try to swap
          // the editor's contents underneath it.
          onRestored={() => window.location.reload()}
        />
      )}

      {sharing && (
        <ShareModal
          documentId={id}
          documentTitle={title}
          owner={owner}
          users={users}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  );
}
