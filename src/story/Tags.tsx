import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { dock } from "./clock";
import { badgeFor, type DeviceId } from "./cues";
import { STORY_DEVICES } from "./devices";
import { anchorOf } from "./network";
import { local, RTL } from "./lang";
import { story } from "./now";
import { heldRow, metaFor, rowOf } from "./payload";
import { fieldName, formatField, STRUCTURES } from "./structures";
import { treeBox } from "./Tree";

// The farm's devices labelled while a platform moment plays: a card on a thin stem above each one,
// with its name, the product it is, its state, and every field of the packet it last sent, as its
// command structure has them (units and precision from the hardware's registry), then a line of
// metadata. Plain DOM over the canvas, moved each frame after the camera has; its text is touched only
// on change. Cards that would cover one another are stacked, the nearer lower, their stems lengthened.

type Tag = {
  root: HTMLDivElement;
  box: HTMLDivElement;
  value: HTMLSpanElement;
  meta: HTMLElement;
  cells: HTMLElement[];
  text: string;
  metaText: string;
  rowText: string;
  tone: string;
  shown: boolean;
  pending: boolean;
  w: number;
  h: number;
  dx: number;
  lift: number;
};

/** How high a card stands above its device at least, px. */
const BASE = 26;
/** The gap kept between stacked cards, px. */
const GAP = 6;

function make(id: DeviceId, layer: HTMLElement): Tag {
  const dev = STORY_DEVICES[id];
  const root = document.createElement("div");
  root.className = id === "cloud" ? "story-tag cloud" : "story-tag";
  root.style.setProperty("--lift", `${BASE}px`);
  const box = document.createElement("div");
  box.className = "story-tag-box";
  const name = document.createElement("b");
  name.textContent = dev?.name ?? id;
  const value = document.createElement("span");
  value.className = "story-tag-value";
  // a reading lays out left to right, a word in the page's direction
  value.dir = "auto";
  box.append(document.createElement("i"), name, value);
  if (dev?.product) {
    const product = document.createElement("small");
    product.textContent = local(dev.product);
    box.append(product);
  }
  // every field its packets carry
  const cells: HTMLElement[] = [];
  const S = dev?.structure !== undefined ? STRUCTURES[dev.structure] : undefined;
  if (S) {
    const grid = document.createElement("dl");
    grid.className = "story-tag-fields";
    for (const f of S.fields) {
      const k = document.createElement("dt");
      k.textContent = fieldName(f);
      const v = document.createElement("dd");
      v.dir = "ltr";
      grid.append(k, v);
      cells.push(v);
    }
    box.append(grid);
  }
  // what it last sent or was asked, and when
  const meta = document.createElement("em");
  meta.className = "story-tag-meta";
  meta.dir = "auto";
  box.append(meta);
  root.append(box);
  layer.append(root);
  return { root, box, value, meta, cells, text: "", metaText: "", rowText: "", tone: "", shown: false, pending: false, w: 0, h: 0, dx: 0, lift: BASE };
}

function show(tag: Tag, on: boolean, delay = 0) {
  if (tag.shown === on) return;
  tag.shown = on;
  tag.root.style.transitionDelay = on ? `${delay}ms` : "0ms";
  tag.root.classList.toggle("on", on);
}

export function Tags() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const layer = useMemo(() => {
    const d = document.createElement("div");
    d.className = "story-tags";
    d.dir = RTL ? "rtl" : "ltr";
    return d;
  }, []);
  const tags = useMemo(() => new Map<DeviceId, Tag>(), []);
  const v = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    document.body.append(layer);
    return () => layer.remove();
  }, [layer]);

  // after the tour's camera (−2) and the view's shift and jitter (−6, −5)
  useFrame((_, delta) => {
    const m = story.open ? story.moment : null;
    for (const [id, tag] of tags) if (!m || !m.tags.includes(id)) show(tag, false);
    const s = story.state;
    if (!m || !s) return;
    const cloud = v.set(...m.cloud).clone();
    const phone = m.phone ? v.set(...m.phone).clone() : undefined;
    const right = (1 - dock.cover) * size.width - 12;
    const L = story.ledger;
    const placed: { x: number; y: number; z: number; tag: Tag }[] = [];

    m.tags.forEach((id, i) => {
      const at = anchorOf(id, cloud, phone);
      if (!at) return;
      v.copy(at);
      const tag = tags.get(id) ?? tags.set(id, make(id, layer)).get(id)!;
      v.project(camera);
      const x = ((v.x + 1) / 2) * size.width, y = ((1 - v.y) / 2) * size.height;
      // in front, on screen, and not under the dock
      const inView = v.z > -1 && v.z < 1 && x > 0 && y > 0 && y < size.height && x < right;
      show(tag, inView, i * 250);
      if (!inView) return;
      tag.root.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      placed.push({ x, y, z: v.z, tag });

      const dev = STORY_DEVICES[id];
      const badge0 = badgeFor(id, s, m.kind, !!dev?.isSwitch);
      // a moment's own text message, on the phone that gets it and on the cloud that sends it
      const badge = badge0 && m.sms && (id === "phone" || (id === "cloud" && badge0.tone === "info" && s.smsAgo !== undefined)) ? { ...badge0, text: id === "phone" ? m.sms.received : m.sms.sent } : badge0;
      const text = badge ? local(badge.text) : "";
      const tone = badge?.tone ?? (tag.cells.length ? "value" : "none");
      if (text !== tag.text) {
        tag.text = text;
        tag.value.textContent = text;
        tag.w = 0;
      }
      // the packet it last sent; a relay or drive as it stands now; else what its last health check took
      if (tag.cells.length) {
        const S = STRUCTURES[dev!.structure!];
        const live = [88, 89, 90, 91].includes(dev!.structure!);
        const row = L?.read.get(id)?.row ?? (live ? rowOf(m, id, story.t) : heldRow(m, id, Math.max(0, story.t - (L?.health.get(id) ?? story.t))));
        const rowText = row ? row.join("|") : "";
        if (row && rowText !== tag.rowText) {
          if (tag.rowText) {
            // a new packet: its values light up for a moment
            tag.root.classList.remove("tick");
            void tag.root.offsetWidth;
            tag.root.classList.add("tick");
          }
          tag.rowText = rowText;
          row.forEach((x, k) => {
            if (tag.cells[k]) tag.cells[k].textContent = formatField(S.fields[k], x);
          });
          tag.w = 0;
        }
      }
      if (tone !== tag.tone) {
        tag.root.classList.remove(`tone-${tag.tone}`);
        tag.root.classList.add(`tone-${tone}`);
        tag.tone = tone;
      }
      const metaText = metaFor(id, L, s);
      if (metaText !== tag.metaText) {
        tag.metaText = metaText;
        tag.meta.textContent = metaText;
        tag.w = 0;
      }
      const pending = s.pending.has(id);
      if (pending !== tag.pending) {
        tag.pending = pending;
        tag.root.classList.toggle("pending", pending);
      }
    });

    // stack the cards so none covers another: the nearest stay lowest, the farther rise over them
    placed.sort((a, b) => a.z - b.z);
    // the page's own corners: the logo, and the architecture tree while it shows
    const boxes: { x0: number; x1: number; y0: number; y1: number }[] = [{ x0: 0, x1: 250, y0: 0, y1: 58 }];
    const tr = treeBox.rect;
    if (tr) boxes.push({ x0: tr.left, x1: tr.right, y0: tr.top, y1: tr.bottom });
    for (const p of placed) {
      const tag = p.tag;
      if (!tag.w) {
        tag.w = tag.box.offsetWidth;
        tag.h = tag.box.offsetHeight;
      }
      // near an edge the box slides in to stay whole, its stem still on the device
      const half = tag.w / 2;
      const dx = Math.round(Math.min(Math.max(p.x - half, 8), right - tag.w) - (p.x - half));
      if (dx !== tag.dx) {
        tag.dx = dx;
        tag.box.style.setProperty("--dx", `${dx}px`);
      }
      const x0 = p.x + dx - half, x1 = x0 + tag.w;
      let lift = BASE;
      for (let pass = 0; pass < 8; pass++) {
        const y1 = p.y - lift, y0 = y1 - tag.h;
        const hit = boxes.find((b) => x0 < b.x1 + GAP && x1 > b.x0 - GAP && y0 < b.y1 + GAP && y1 > b.y0 - GAP);
        if (!hit) break;
        lift = p.y - hit.y0 + GAP;
      }
      // never off the top of the screen
      lift = Math.min(lift, Math.max(BASE, p.y - tag.h - 8));
      boxes.push({ x0, x1, y0: p.y - lift - tag.h, y1: p.y - lift });
      // eased, so the cards don't jump as the view turns
      tag.lift += (lift - tag.lift) * Math.min(1, delta * 5);
      tag.root.style.setProperty("--lift", `${tag.lift.toFixed(1)}px`);
    }
  }, -1);

  return null;
}
