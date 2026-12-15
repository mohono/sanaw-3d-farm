// Prefer live camera flights on every WebGL2 device. Keep the illustrated
// presentation for explicit low-data links and browsers without WebGL2.
export function wantsLite(): boolean {
  if (new URLSearchParams(location.search).get("lite") === "1") return true;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !gl;
  } catch {
    return true;
  }
}

export function chooseFull() {
  const q = new URLSearchParams(location.search);
  q.set("lite", "0");
  location.search = q.toString();
}
