"use client";

import { useEffect, useState } from "react";
import { EditorContent as TiptapContent, type JSONContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import { ArrowLeft, History, Loader2, RotateCcw, X } from "lucide-react";
import { api, ApiError } from "@/lib/client-api";
import type { VersionDetail, VersionSummary } from "@/lib/types";
import { Avatar, Button, cx, ErrorNote } from "./ui";

function when(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Renders a stored Tiptap tree without allowing edits. */
function VersionPreview({ content }: { content: VersionDetail["content"] }) {
  const editor = useEditor(
    {
      editable: false,
      immediatelyRender: false,
      extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] } }), Underline],
      content: content as unknown as JSONContent,
      editorProps: { attributes: { class: "prose-doc max-w-none text-[15px]" } },
    },
    [content],
  );

  return <TiptapContent editor={editor} />;
}

export function HistoryPanel({
  documentId,
  canRestore,
  onClose,
  onRestored,
}: {
  documentId: string;
  canRestore: boolean;
  onClose: () => void;
  onRestored: () => void;
}) {
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [selected, setSelected] = useState<VersionDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .versions(documentId)
      .then((r) => setVersions(r.versions))
      .catch((caught) => {
        setVersions([]);
        setError(caught instanceof ApiError ? caught.message : "Could not load history");
      });
  }, [documentId]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (selected) setSelected(null);
        else onClose();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, selected]);

  async function open(version: VersionSummary) {
    setLoadingDetail(true);
    setError(null);
    try {
      const { version: detail } = await api.version(documentId, version.id);
      setSelected(detail);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not open that version");
    } finally {
      setLoadingDetail(false);
    }
  }

  async function restore() {
    if (!selected) return;
    setRestoring(true);
    setError(null);
    try {
      await api.restoreVersion(documentId, selected.id);
      onRestored();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not restore that version");
      setRestoring(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-ink-900/20 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-title"
        className="flex h-full w-full max-w-md flex-col border-l border-line-strong bg-canvas shadow-xl"
      >
        <header className="flex items-center gap-2 border-b border-line px-4 py-3">
          {selected && (
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label="Back to version list"
              className="rounded-md p-1.5 text-ink-500 transition-colors hover:bg-workspace hover:text-ink-900"
            >
              <ArrowLeft aria-hidden className="size-4" />
            </button>
          )}
          <History aria-hidden className="size-4 shrink-0 text-ink-500" />
          <h2 id="history-title" className="flex-1 text-[15px] font-semibold text-ink-900">
            {selected ? when(selected.created_at) : "Version history"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="rounded-md p-1.5 text-ink-500 transition-colors hover:bg-workspace hover:text-ink-900"
          >
            <X aria-hidden className="size-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-3">
          {error && (
            <div className="mb-3">
              <ErrorNote>{error}</ErrorNote>
            </div>
          )}

          {selected ? (
            <>
              <p className="mb-3 text-[13px] text-ink-500">
                {selected.saved_by_name ?? "Someone"} · {selected.word_count}{" "}
                {selected.word_count === 1 ? "word" : "words"}
              </p>
              <div className="rounded-xl border border-line bg-workspace-raised px-5 py-5">
                <h3 className="mb-3 text-[17px] font-semibold text-ink-900">{selected.title}</h3>
                <VersionPreview content={selected.content} />
              </div>
            </>
          ) : versions === null ? (
            <p className="flex items-center gap-2 py-6 text-sm text-ink-500">
              <Loader2 aria-hidden className="size-4 animate-spin" /> Loading history…
            </p>
          ) : versions.length === 0 ? (
            <p className="py-6 text-sm text-ink-500">
              No history yet. Snapshots are taken as the document is edited.
            </p>
          ) : (
            <ol className="space-y-1">
              {versions.map((version, index) => (
                <li key={version.id}>
                  <button
                    type="button"
                    onClick={() => open(version)}
                    disabled={loadingDetail}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-workspace disabled:opacity-60"
                  >
                    <Avatar
                      name={version.saved_by_name ?? "Unknown"}
                      accent={version.saved_by_accent ?? "indigo"}
                      size={28}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-medium text-ink-900">
                          {when(version.created_at)}
                        </span>
                        {index === 0 && (
                          <span className="shrink-0 rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent">
                            Latest
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-[11px] text-ink-500">
                        {version.saved_by_name ?? "Unknown"} · {version.word_count}{" "}
                        {version.word_count === 1 ? "word" : "words"}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>

        <footer
          className={cx(
            "border-t border-line px-4 py-3",
            selected ? "flex items-center justify-between gap-3" : "",
          )}
        >
          {selected ? (
            <>
              <p className="text-[11px] leading-tight text-ink-500">
                Restoring saves the current version first, so it is undoable.
              </p>
              <Button
                variant="primary"
                size="sm"
                busy={restoring}
                disabled={!canRestore}
                title={canRestore ? undefined : "You need edit access to restore a version"}
                onClick={restore}
              >
                <RotateCcw aria-hidden className="size-3.5" />
                Restore
              </Button>
            </>
          ) : (
            <p className="text-[11px] leading-relaxed text-ink-500">
              A snapshot is taken when a document is created, when a different person edits it,
              and at most once every two minutes while someone is typing.
            </p>
          )}
        </footer>
      </aside>
    </div>
  );
}
