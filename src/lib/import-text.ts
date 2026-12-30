import type { EditorContent } from "./types";

type Node = Record<string, unknown>;

function textNode(value: string): Node {
  return { type: "text", text: value };
}

/** A paragraph whose internal newlines survive as explicit hard breaks. */
function paragraph(lines: string[]): Node {
  const content: Node[] = [];
  lines.forEach((line, index) => {
    if (index > 0) content.push({ type: "hardBreak" });
    if (line.length > 0) content.push(textNode(line));
  });
  return content.length > 0 ? { type: "paragraph", content } : { type: "paragraph" };
}

function listItem(text: string): Node {
  return { type: "listItem", content: [paragraph([text])] };
}

/**
 * Turns a plain-text or Markdown file into a Tiptap document.
 *
 * This is deliberately a small, predictable subset — headings, bullet and
 * ordered lists, and paragraphs with line breaks — rather than a full Markdown
 * parser. The input is only ever placed into text nodes, so a file containing
 * HTML or a script tag is stored and rendered as literal text.
 */
export function textToEditorContent(raw: string, treatAsMarkdown: boolean): EditorContent {
  const normalised = raw.replace(/\r\n?/g, "\n").replace(/\u0000/g, "");
  const blocks = normalised.split(/\n{2,}/);
  const content: Node[] = [];

  for (const block of blocks) {
    // Drop blank lines at either end of the block: a trailing newline at the
    // end of a file must not stop a list from being recognised as a list.
    const lines = block.split("\n");
    while (lines.length > 0 && lines[0].trim() === "") lines.shift();
    while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
    if (lines.length === 0) continue;

    const trimmed = lines.map((l) => l.trim());

    if (treatAsMarkdown) {
      const heading = trimmed[0].match(/^(#{1,3})\s+(.*)$/);
      if (heading && lines.length === 1) {
        content.push({
          type: "heading",
          attrs: { level: heading[1].length },
          content: [textNode(heading[2])],
        });
        continue;
      }

      if (trimmed.every((l) => /^[-*+]\s+/.test(l))) {
        content.push({
          type: "bulletList",
          content: trimmed.map((l) => listItem(l.replace(/^[-*+]\s+/, ""))),
        });
        continue;
      }

      if (trimmed.every((l) => /^\d+[.)]\s+/.test(l))) {
        content.push({
          type: "orderedList",
          content: trimmed.map((l) => listItem(l.replace(/^\d+[.)]\s+/, ""))),
        });
        continue;
      }
    }

    content.push(paragraph(lines));
  }

  if (content.length === 0) content.push({ type: "paragraph" });
  return { type: "doc", content };
}

/** "meeting-notes.final.txt" -> "meeting-notes.final" */
export function titleFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, "").trim();
  return base.length > 0 ? base.slice(0, 200) : "Imported document";
}
