import table from "./visibility.json";
import { chapters } from "./chapters";

// What each chapter's route never shows (tools/visibility.mjs measures it from rendered pixels).

const hidden = chapters.map((c) => new Set((table as Record<string, string[]>)[c.id] ?? []));

export const hiddenInChapter = (part: string, chapter: number) => hidden[chapter]?.has(part) ?? false;
