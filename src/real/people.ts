import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Look, Pose } from "../kit/people";
import { getPack } from "./realize";

// Workers from the character pipeline (tools/blender/people.py), dressed in each staff look. A figure
// stays what the code-built one was: a body and a head on its neck pivot, coloured per vertex, so
// every crew on the estate can use it as it stands. Colour = the look's colour for that body region,
// times the shading baked into the model.

const NECK = 1.5;
const BOOTS = "#2c241d", HAIR = "#17120e", BAND = "#d9dad5";

/** A stable choice of body per look, so a person doesn't change between meshes: about one worker in three is a woman. */
function variantOf(look: Look) {
  let h = 0;
  for (const c of look.skin + look.shirt) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 3 === 0 ? "f" : "m";
}

function coloured(g: THREE.BufferGeometry, hex: string) {
  const n = g.index ? g.toNonIndexed() : g.clone();
  const occ = n.getAttribute("aOcc") as THREE.BufferAttribute | undefined;
  const c = new THREE.Color(hex);
  const count = n.getAttribute("position").count;
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const k = occ ? 0.35 + 0.65 * (1 - occ.getX(i)) : 1;
    col.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  for (const name of Object.keys(n.attributes)) if (name !== "position" && name !== "normal") n.deleteAttribute(name);
  n.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return n;
}

const cache = new Map<string, { body: THREE.BufferGeometry; head: THREE.BufferGeometry }>();

/** The real figure for a pose and look, or null if the models aren't there (then the code-built one stands in). */
export function realFigure(pose: Pose, look: Look) {
  const v = variantOf(look);
  const pack = getPack(`people_${v}`);
  if (!pack) return null;
  const key = `${v}|${pose}|${look.shirt}|${look.trousers}|${look.vest}|${look.skin}|${look.hat}|${look.hatColor}`;
  const hit = cache.get(key);
  if (hit) return { body: hit.body.clone(), head: hit.head.clone() };

  const take = (region: string) => pack.get(`${v}__${pose}__${region}`);
  const bodyParts: THREE.BufferGeometry[] = [];
  for (const [region, hex] of [["skin", look.skin], ["shirt", look.shirt], ["vest", look.vest], ["band", BAND], ["trousers", look.trousers], ["boots", BOOTS]] as const) {
    const g = take(region);
    if (g) bodyParts.push(coloured(g, hex));
  }
  const headParts: THREE.BufferGeometry[] = [];
  for (const [region, hex] of [["head", look.skin], ["hair", HAIR]] as const) {
    const g = take(region);
    if (g) headParts.push(coloured(g, hex));
  }
  const hat = pack.get(`${v}__${look.hat}`);
  if (hat) headParts.push(coloured(hat, look.hatColor));
  if (!bodyParts.length || !headParts.length) return null;
  const figure = { body: mergeGeometries(bodyParts), head: mergeGeometries(headParts).translate(0, -NECK, 0) };
  cache.set(key, figure);
  return { body: figure.body.clone(), head: figure.head.clone() };
}
