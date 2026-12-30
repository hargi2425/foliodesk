"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent as TiptapContent, type JSONContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Placeholder from "@tiptap/extension-placeholder";
import { AlertCircle, Check, Loader2, Lock } from "lucide-react";
import { api, ApiError } from "@/lib/client-api";
import type { EditorContent } from "@/lib/types";
import { Toolbar } from "./Toolbar";

export type SaveState = "idle" | "saving" | "saved" | "error";

const AUTOSAVE_DELAY_MS = 900;

function SaveIndicator({
  state,
  readOnly,
  onRetry,
}: {
  state: SaveState;
  readOnly: boolean;
  onRetry: () => void;
}) {
  if (readOnly) {
    return (
      <span className="flex items-center gap-1.5 text-[12px] text-ink-500">
        <Lock aria-hidden className="size-3.5" /> View only
      </span>
    );
  }

  if (state === "saving") {
    return (
      <span className="flex items-center gap-1.5 text-[12px] text-ink-500" role="status">
        <Loader2 aria-hidden className="size-3.5 animate-spin" /> Saving…
      </span>
    );
  }

  if (state === "error") {
    return (
      <button
        type="button"
        onClick={onRetry}
        className="flex items-center gap-1.5 text-[12px] font-medium text-danger hover:underline"
      >
        <AlertCircle aria-hidden className="size-3.5" /> Save failed — retry
      </button>
    );
  }

  if (state === "saved") {
    return (
      <span className="flex items-center gap-1.5 text-[12px] text-ink-500" role="status">
        <Check aria-hidden className="size-3.5 text-positive" /> All changes saved
      </span>
    );
  }

  return <span className="text-[12px] text-ink-300">Ready</span>;
}

export function Editor({
  documentId,
  initialContent,
  readOnly,
  onSaveStateChange,
  renderHeader,
  renderBody,
}: {
  documentId: string;
  initialContent: EditorContent;
  readOnly: boolean;
  onSaveStateChange?: (state: SaveState) => void;
  renderHeader: (args: {
    toolbar: React.ReactNode;
    indicator: React.ReactNode;
    words: number;
  }) => React.ReactNode;
  /** Receives the editable surface so the page controls the page chrome. */
  renderBody: (surface: React.ReactNode) => React.ReactNode;
}) {
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [words, setWords] = useState(0);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<EditorContent | null>(null);

  /**
   * Monotonic counter bumped on every keystroke. A save captures the counter
   * before it starts; when it resolves it only reports "saved" if no newer
   * edit arrived meanwhile. Without this, a slow request finishing after a
   * fast one would show "All changes saved" while newer text is still unsaved.
   */
  const revision = useRef(0);
  const savedRevision = useRef(0);

  const setState = useCallback(
    (state: SaveState) => {
      setSaveState(state);
      onSaveStateChange?.(state);
    },
    [onSaveStateChange],
  );

  const flush = useCallback(async () => {
    const content = pending.current;
    if (!content) return;

    const attempt = revision.current;
    setState("saving");

    try {
      await api.updateDocument(documentId, { content });

      // A newer keystroke landed while this request was in flight: another
      // save is already queued, so leave the indicator on "Saving…".
      if (attempt !== revision.current) return;

      savedRevision.current = attempt;
      pending.current = null;
      setState("saved");
    } catch (caught) {
      if (attempt !== revision.current) return;
      console.error("[foliodesk] autosave failed:", caught);
      setState("error");
      if (caught instanceof ApiError && caught.status === 403) {
        // Access was revoked mid-session; stop retrying silently.
        pending.current = null;
      }
    }
  }, [documentId, setState]);

  const editor = useEditor({
    editable: !readOnly,
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Underline,
      Placeholder.configure({ placeholder: "Start writing…" }),
    ],
    // Our stored shape is deliberately looser than Tiptap's JSONContent so a
    // future schema change cannot break persistence; Tiptap validates it anyway.
    content: initialContent as unknown as JSONContent,
    editorProps: {
      attributes: {
        class: "prose-doc min-h-[60vh] max-w-none",
        "aria-label": "Document body",
      },
    },
    onCreate: ({ editor: instance }) => {
      setWords(instance.state.doc.textContent.trim().split(/\s+/).filter(Boolean).length);
    },
    onUpdate: ({ editor: instance }) => {
      setWords(instance.state.doc.textContent.trim().split(/\s+/).filter(Boolean).length);
      if (readOnly) return;

      revision.current += 1;
      pending.current = instance.getJSON() as EditorContent;
      setState("saving");

      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), AUTOSAVE_DELAY_MS);
    },
  });

  // Save anything still pending when the tab is hidden or closed.
  useEffect(() => {
    function onHide() {
      if (pending.current) void flush();
    }
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [flush]);

  return (
    <>
      {renderHeader({
        toolbar: editor ? <Toolbar editor={editor} disabled={readOnly} /> : null,
        indicator: (
          <SaveIndicator state={saveState} readOnly={readOnly} onRetry={() => void flush()} />
        ),
        words,
      })}
      {renderBody(<TiptapContent editor={editor} />)}
    </>
  );
}
