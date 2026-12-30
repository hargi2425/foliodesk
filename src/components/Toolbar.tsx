"use client";

import type { Editor } from "@tiptap/react";
// Imported for their TypeScript command declarations (declaration merging):
// StarterKit registers these extensions at runtime, but the chain() types only
// appear once the packages themselves are part of the compilation.
import "@tiptap/starter-kit";
import "@tiptap/extension-underline";
import {
  Bold,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { cx } from "./ui";

type Action = {
  key: string;
  label: string;
  shortcut?: string;
  icon: typeof Bold;
  run: () => void;
  isActive?: () => boolean;
  isDisabled?: () => boolean;
};

export function Toolbar({ editor, disabled }: { editor: Editor; disabled: boolean }) {
  const groups: Action[][] = [
    [
      {
        key: "bold",
        label: "Bold",
        shortcut: "Ctrl+B",
        icon: Bold,
        run: () => editor.chain().focus().toggleBold().run(),
        isActive: () => editor.isActive("bold"),
      },
      {
        key: "italic",
        label: "Italic",
        shortcut: "Ctrl+I",
        icon: Italic,
        run: () => editor.chain().focus().toggleItalic().run(),
        isActive: () => editor.isActive("italic"),
      },
      {
        key: "underline",
        label: "Underline",
        shortcut: "Ctrl+U",
        icon: UnderlineIcon,
        run: () => editor.chain().focus().toggleUnderline().run(),
        isActive: () => editor.isActive("underline"),
      },
    ],
    [1, 2, 3].map((level) => ({
      key: `h${level}`,
      label: `Heading ${level}`,
      icon: [Heading1, Heading2, Heading3][level - 1],
      run: () =>
        editor
          .chain()
          .focus()
          .toggleHeading({ level: level as 1 | 2 | 3 })
          .run(),
      isActive: () => editor.isActive("heading", { level }),
    })),
    [
      {
        key: "bullet",
        label: "Bulleted list",
        icon: List,
        run: () => editor.chain().focus().toggleBulletList().run(),
        isActive: () => editor.isActive("bulletList"),
      },
      {
        key: "ordered",
        label: "Numbered list",
        icon: ListOrdered,
        run: () => editor.chain().focus().toggleOrderedList().run(),
        isActive: () => editor.isActive("orderedList"),
      },
    ],
    [
      {
        key: "undo",
        label: "Undo",
        shortcut: "Ctrl+Z",
        icon: Undo2,
        run: () => editor.chain().focus().undo().run(),
        isDisabled: () => !editor.can().undo(),
      },
      {
        key: "redo",
        label: "Redo",
        shortcut: "Ctrl+Shift+Z",
        icon: Redo2,
        run: () => editor.chain().focus().redo().run(),
        isDisabled: () => !editor.can().redo(),
      },
    ],
  ];

  return (
    <div
      role="toolbar"
      aria-label="Text formatting"
      className="flex flex-wrap items-center gap-0.5"
    >
      {groups.map((group, index) => (
        <div key={index} className="flex items-center gap-0.5">
          {index > 0 && <span aria-hidden className="mx-1.5 h-5 w-px bg-line" />}
          {group.map((action) => {
            const active = action.isActive?.() ?? false;
            const isDisabled = disabled || (action.isDisabled?.() ?? false);
            const Icon = action.icon;
            return (
              <button
                key={action.key}
                type="button"
                onClick={action.run}
                disabled={isDisabled}
                aria-pressed={action.isActive ? active : undefined}
                aria-label={action.label}
                title={action.shortcut ? `${action.label} (${action.shortcut})` : action.label}
                className={cx(
                  "flex size-8 items-center justify-center rounded-md transition-colors",
                  "disabled:cursor-not-allowed disabled:text-ink-300",
                  active
                    ? "bg-accent-soft text-accent"
                    : "text-ink-700 hover:bg-workspace hover:text-ink-900",
                )}
              >
                <Icon aria-hidden className="size-4" />
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
