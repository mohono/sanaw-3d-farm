export const TOUR = typeof location !== "undefined" && new URLSearchParams(location.search).get("tour") === "1";

export function tourLink(enabled: boolean) {
  const url = new URL(location.href);
  if (enabled) url.searchParams.set("tour", "1");
  else url.searchParams.delete("tour");
  url.searchParams.delete("at");
  url.searchParams.delete("scene");
  return url.href;
}
