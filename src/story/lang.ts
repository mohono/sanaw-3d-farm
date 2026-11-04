// The platform story's language and the recordings' theme, from the address. The tour is Persian by
// default (the user's choice, 2026-11-04); ?lang=en for English, the main site's other recorded
// language. ?theme=light for the platform's light theme, dark otherwise. Kept free of other imports.

const q = typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();

export type Lang = "en" | "fa";
export const LANG: Lang = q.get("lang") === "en" ? "en" : "fa";
export const THEME: "dark" | "light" = q.get("theme") === "light" ? "light" : "dark";
export const RTL = LANG === "fa";

/** A text in both languages. */
export type Tx = { en: string; fa: string };
export const t = (x: Tx | string) => (typeof x === "string" ? x : x[LANG]);

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
/** A reading as the platform writes it in the visitor's language: Persian digits and signs in Persian. */
export function local(s: string) {
  if (LANG !== "fa") return s;
  return s
    .replace(/(\d)\.(\d)/g, "$1٫$2")
    .replace(/\d/g, (d) => FA_DIGITS[+d])
    .replace(/% full/g, "٪ پر")
    .replace(/%/g, "٪")
    .replace(/\bha\b/g, "هکتار");
}
