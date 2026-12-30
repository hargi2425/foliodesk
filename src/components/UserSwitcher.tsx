"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { api } from "@/lib/client-api";
import type { User } from "@/lib/types";
import { Avatar, cx } from "./ui";

/**
 * Simulated sign-in. Reviewers switch between seeded identities to exercise
 * sharing without registering. Clearly labelled so nobody mistakes it for
 * real authentication.
 */
export function UserSwitcher({
  current,
  users,
  onSwitched,
}: {
  current: User;
  users: User[];
  onSwitched: (user: User) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function choose(user: User) {
    if (user.id === current.id) {
      setOpen(false);
      return;
    }
    setPending(user.id);
    try {
      await api.switchUser(user.id);
      onSwitched(user);
      setOpen(false);
    } finally {
      setPending(null);
    }
  }

  return (
    <div ref={container} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-lg border border-line bg-canvas px-2.5 py-2 text-left transition-colors hover:border-line-strong"
      >
        <Avatar name={current.name} accent={current.accent} size={30} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-ink-900">
            {current.name}
          </span>
          <span className="block truncate text-[11px] text-ink-500">
            {current.role_title}
          </span>
        </span>
        <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-ink-300" />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute bottom-full left-0 z-30 mb-2 w-full overflow-hidden rounded-xl border border-line-strong bg-canvas shadow-lg"
        >
          <p className="border-b border-line bg-workspace px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-ink-500">
            Demo accounts · simulated sign-in
          </p>
          {users.map((user) => (
            <button
              key={user.id}
              type="button"
              role="option"
              aria-selected={user.id === current.id}
              disabled={pending !== null}
              onClick={() => choose(user)}
              className={cx(
                "flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-workspace",
                pending === user.id && "opacity-60",
              )}
            >
              <Avatar name={user.name} accent={user.accent} size={28} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-ink-900">
                  {user.name}
                </span>
                <span className="block truncate text-[11px] text-ink-500">{user.email}</span>
              </span>
              {user.id === current.id && (
                <Check aria-hidden className="size-4 shrink-0 text-accent" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
