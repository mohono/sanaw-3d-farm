// The realistic version of the farm is opt-in while it is being built: add ?real=1 to the address.
// Kept free of other imports, because the land's config and the shaders all read it.

export const REAL = typeof location !== "undefined" && new URLSearchParams(location.search).get("real") === "1";

const params = typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();

/** ?real=1&quality=max : the best this version can draw, whatever it costs in frame rate. */
export const MAX_QUALITY = REAL && params.get("quality") === "max";
/** How many pixels it draws per screen pixel in that mode; ?dpr= overrides it for a smaller GPU. */
export const MAX_DPR = Number(params.get("dpr")) || 2;
