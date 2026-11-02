// The guided tour is opt-in while it is being built: add &tour=1 to the address.
// Kept free of other imports, like real/flag.ts.

export const TOUR = typeof location !== "undefined" && new URLSearchParams(location.search).get("tour") === "1";
