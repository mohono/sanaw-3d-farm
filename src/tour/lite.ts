// Which visitors get the light tour (a filmed video of it) instead of the live 3D farm. The 3D is
// judged on a GTX 950M laptop (the user's minimum, 2026-11-02); phones, tablets and integrated
// graphics run it as a slideshow, so they get the film, with a button to open the 3D anyway.
// Decided before anything loads, so they never download the models. Kept free of other imports.
//   ?lite=1 forces the light tour, ?lite=0 the 3D. Automated browsers (the shot tools) always get the 3D.

const KEY = "sanaw-farm-3d";

function weakGpu(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return true;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    // Intel's discrete Arc cards and Apple's M chips on a desktop are strong enough
    if (/\barc\b/i.test(name)) return false;
    if (/apple m\d/i.test(name) && navigator.maxTouchPoints < 2) return false;
    return /intel|mali|adreno|powervr|apple|swiftshader|llvmpipe|basic render/i.test(name);
  } catch {
    return true;
  }
}

function phoneOrTablet(): boolean {
  const ua = navigator.userAgent;
  // an iPad says it is a Mac, but has a touch screen
  return /android|iphone|ipad|ipod|mobile/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}

/** Should this visitor get the light tour? */
export function wantsLite(): boolean {
  const forced = new URLSearchParams(location.search).get("lite");
  if (forced === "1") return true;
  if (forced === "0" || navigator.webdriver) return false;
  try {
    if (localStorage.getItem(KEY) === "1") return false;
  } catch {
    /* no storage: decide afresh */
  }
  return phoneOrTablet() || weakGpu();
}

/** The visitor chose the 3D anyway: remember it, and load it. */
export function chooseFull() {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    /* it still loads this time */
  }
  const q = new URLSearchParams(location.search);
  q.set("lite", "0");
  location.search = q.toString();
}
