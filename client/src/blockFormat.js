import { normalizeVideoUrl } from "./videoUrl.js";

// A block is "structured" (movements split into scheme/reps/load - the
// default, and what every program saved before this existed uses) or
// "freeText" (the coach's own wording, shown as written). The exercises
// array is always kept, even for free-text blocks: it's what the demo links
// hang off, and it lets the coach flip a block back without losing anything.
export function isFreeText(block) {
  return block?.format === "freeText" && !!block.freeText?.trim();
}

// Demo links for a free-text block: one per movement that has a valid link,
// labelled with the movement name.
export function demoLinks(block) {
  return (block.exercises || [])
    .map((ex) => ({ name: ex.name, href: normalizeVideoUrl(ex.videoUrl) }))
    .filter((link) => link.href);
}

// A free-text block has no per-movement notes section, so any notes that
// were attached to individual movements are folded in with the block notes
// rather than silently disappearing.
export function freeTextNotes(block) {
  const parts = [];
  if (block.blockNotes) parts.push(block.blockNotes);
  for (const ex of block.exercises || []) {
    if (ex.notes) parts.push(`${ex.name}: ${ex.notes}`);
  }
  return parts.join("\n");
}

// Starting point when the coach switches a structured block to free text, so
// they edit a draft instead of retyping the whole piece.
export function draftFreeText(block) {
  const lines = [];
  if (block.blockScheme) lines.push(block.blockScheme);
  for (const ex of block.exercises || []) {
    const line = [ex.scheme, ex.reps, ex.name, ex.load ? `@ ${ex.load}` : null, ex.rest ? `(rest ${ex.rest})` : null]
      .filter(Boolean)
      .join(" ");
    if (line) lines.push(line);
  }
  return lines.join("\n");
}
