"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { api, ApiError } from "@/lib/client-api";
import type { Collaborator, User } from "@/lib/types";
import { Avatar, Button, ErrorNote } from "./ui";

export function ShareModal({
  documentId,
  documentTitle,
  owner,
  users,
  onClose,
}: {
  documentId: string;
  documentTitle: string;
  owner: User | null;
  users: User[];
  onClose: () => void;
}) {
  const [collaborators, setCollaborators] = useState<Collaborator[] | null>(null);
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .collaborators(documentId)
      .then((r) => setCollaborators(r.collaborators))
      .catch((e) => {
        setCollaborators([]);
        setError(e instanceof ApiError ? e.message : "Could not load collaborators");
      });
  }, [documentId]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function grant(user: User, permission: "view" | "edit") {
    setBusyUser(user.id);
    setError(null);
    try {
      const { collaborators: next } = await api.share(documentId, user.id, permission);
      setCollaborators(next);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not share this document");
    } finally {
      setBusyUser(null);
    }
  }

  async function revoke(userId: string) {
    setBusyUser(userId);
    setError(null);
    try {
      const { collaborators: next } = await api.revoke(documentId, userId);
      setCollaborators(next);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not revoke access");
    } finally {
      setBusyUser(null);
    }
  }

  const sharedIds = new Set((collaborators ?? []).map((c) => c.user_id));
  const available = users.filter((u) => u.id !== owner?.id && !sharedIds.has(u.id));

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/25 p-4 backdrop-blur-[2px] sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-line-strong bg-canvas shadow-xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 id="share-title" className="text-[15px] font-semibold text-ink-900">
              Share document
            </h2>
            <p className="mt-0.5 truncate text-[13px] text-ink-500">{documentTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 rounded-md p-1.5 text-ink-500 transition-colors hover:bg-workspace hover:text-ink-900"
          >
            <X aria-hidden className="size-4" />
          </button>
        </header>

        <div className="max-h-[60vh] space-y-5 overflow-y-auto px-5 py-4">
          {error && <ErrorNote>{error}</ErrorNote>}

          <section>
            <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wide text-ink-500">
              People with access
            </h3>
            <ul className="space-y-1">
              {owner && (
                <li className="flex items-center gap-2.5 rounded-lg px-1 py-1.5">
                  <Avatar name={owner.name} accent={owner.accent} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-ink-900">
                      {owner.name}
                    </span>
                    <span className="block truncate text-[11px] text-ink-500">{owner.email}</span>
                  </span>
                  <span className="shrink-0 text-[12px] text-ink-500">Owner</span>
                </li>
              )}

              {collaborators === null ? (
                <li className="flex items-center gap-2 px-1 py-2 text-[13px] text-ink-500">
                  <Loader2 aria-hidden className="size-4 animate-spin" /> Loading…
                </li>
              ) : (
                collaborators.map((person) => (
                  <li key={person.share_id} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5">
                    <Avatar name={person.name} size={30} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-ink-900">
                        {person.name}
                      </span>
                      <span className="block truncate text-[11px] text-ink-500">
                        {person.permission === "edit" ? "Can edit" : "View only"}
                      </span>
                    </span>
                    <Button
                      size="sm"
                      variant="danger"
                      busy={busyUser === person.user_id}
                      onClick={() => revoke(person.user_id)}
                    >
                      Remove
                    </Button>
                  </li>
                ))
              )}
            </ul>
          </section>

          <section>
            <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wide text-ink-500">
              Add a teammate
            </h3>
            {available.length === 0 ? (
              <p className="flex items-center gap-1.5 text-[13px] text-ink-500">
                <Check aria-hidden className="size-4 text-positive" />
                Everyone in the demo workspace already has access.
              </p>
            ) : (
              <ul className="space-y-1">
                {available.map((person) => (
                  <li key={person.id} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5">
                    <Avatar name={person.name} accent={person.accent} size={30} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-ink-900">
                        {person.name}
                      </span>
                      <span className="block truncate text-[11px] text-ink-500">{person.email}</span>
                    </span>
                    <Button
                      size="sm"
                      busy={busyUser === person.id}
                      onClick={() => grant(person, "view")}
                    >
                      View
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      busy={busyUser === person.id}
                      onClick={() => grant(person, "edit")}
                    >
                      Edit
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <footer className="border-t border-line bg-workspace px-5 py-3">
          <p className="text-[11px] leading-relaxed text-ink-500">
            Sharing is enforced on the server for every read and write. Only the owner can grant
            or revoke access.
          </p>
        </footer>
      </div>
    </div>
  );
}
