import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { dock } from "./clock";
import { badgeFor, type DeviceId } from "./cues";
import { STORY_DEVICES } from "./devices";
import { anchorOf } from "./network";
import { local, RTL } from "./lang";
import { story } from "./now";
import { heldReading, metaFor } from "./payload";

// The farm's devices labelled while a platform moment plays: a small tag on a thin stem above each
// one, with its name, the product it is, and its state or reading as the recording has it. Plain
// DOM over the canvas, moved each frame after the camera has; its text is touched only on change.

type Tag = { root: HTMLDivElement; box: HTMLDivElement; value: HTMLSpanElement; meta: HTMLElement; text: string; metaText: string; tone: string; shown: boolean; pending: boolean; width: number; dx: number; tick: number };

/** How high a tag's box stands above its device, px, so neighbours don't cover each other. */
const LIFT: Record<DeviceId, number> = {
  "water.flow": 64, "water.booster": 30, "water.valve": 96, "water.pump": 40, "water.tank": 46, "water.station": 44, gateway: 36,
  // boxes that share a rack or a frame stand one above another
  "wheat.climate": 30, "wheat.solar": 44, "wheat.station": 118,
  "grain.fan": 24, "grain.climate": 62, "grain.station": 40,
  "orchard.pump": 26, "orchard.valve": 62, "orchard.valve4": 98, "orchard.flow": 40, "orchard.tank": 34, "orchard.station": 44,
  "maize.pivot": 26, "maize.climate": 62, "maize.station": 98,
  "weather.wind": 24, "weather.windDir": 64, "weather.light": 24, "weather.climate": 150, "weather.station": 104, "weather.solar": 24,
  "ghA.climate2": 36, "ghA.light2": 36,
  "ghA.fan1": 26, "ghA.fan2": 86, "ghA.fan3": 146, "ghA.station": 206, "ghB.station": 40, "ghA.climate": 30, "ghA.light": 30,
};

function make(id: DeviceId, layer: HTMLElement): Tag {
  const dev = STORY_DEVICES[id];
  const root = document.createElement("div");
  root.className = id === "cloud" ? "story-tag cloud" : "story-tag";
  root.style.setProperty("--lift", `${LIFT[id] ?? 36}px`);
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
  // what it last sent or was asked, and when
  const meta = document.createElement("em");
  meta.className = "story-tag-meta";
  meta.dir = "auto";
  box.append(meta);
  root.append(box);
  layer.append(root);
  return { root, box, value, meta, text: "", metaText: "", tone: "", shown: false, pending: false, width: 0, dx: 0, tick: 0 };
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
  useFrame(() => {
    const m = story.open ? story.moment : null;
    for (const [id, tag] of tags) if (!m || !m.tags.includes(id)) show(tag, false);
    const s = story.state;
    if (!m || !s) return;
    const cloud = v.set(...m.cloud).clone();
    const phone = m.phone ? v.set(...m.phone).clone() : undefined;

    m.tags.forEach((id, i) => {
      const at = anchorOf(id, cloud, phone);
      if (!at) return;
      v.copy(at);
      const tag = tags.get(id) ?? tags.set(id, make(id, layer)).get(id)!;
      v.project(camera);
      const x = ((v.x + 1) / 2) * size.width, y = ((1 - v.y) / 2) * size.height;
      // in front, on screen, and not under the dock
      const inView = v.z > -1 && v.z < 1 && x > 0 && y > 0 && y < size.height && x < (1 - dock.cover) * size.width - 12;
      show(tag, inView, i * 250);
      if (!inView) return;
      tag.root.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      // near an edge the box slides in to stay whole, its stem still on the device
      if (!tag.width) tag.width = tag.box.offsetWidth;
      const right = (1 - dock.cover) * size.width - 12, half = tag.width / 2;
      const dx = Math.round(Math.min(Math.max(x - half, 8), right - tag.width) - (x - half));
      if (dx !== tag.dx) {
        tag.dx = dx;
        tag.box.style.setProperty("--dx", `${dx}px`);
      }

      const dev = STORY_DEVICES[id];
      const badge = badgeFor(id, s, m.kind, !!dev?.isSwitch);
      // a reading changes only when a packet takes a new one away: the last one sent, else the one its last health check carried
      const L = story.ledger;
      const read = L?.read.get(id);
      const reading = dev?.reading ? read?.v ?? heldReading(m, id, Math.max(0, story.t - (L?.health.get(id) ?? story.t))) : "";
      const text = badge ? local(badge.text) : reading;
      const tone = badge?.tone ?? (text ? "value" : "none");
      if (text !== tag.text) {
        if (tag.text && tone === "value") {
          // a new reading: the value lights up for a moment
          tag.root.classList.remove("tick");
          void tag.root.offsetWidth;
          tag.root.classList.add("tick");
        }
        tag.width = 0;
        tag.text = text;
        tag.value.textContent = text;
      }
      const metaText = metaFor(id, L, s);
      if (metaText !== tag.metaText) {
        tag.metaText = metaText;
        tag.meta.textContent = metaText;
        tag.width = 0;
      }
      if (tone !== tag.tone) {
        tag.root.classList.remove(`tone-${tag.tone}`);
        tag.root.classList.add(`tone-${tone}`);
        tag.tone = tone;
      }
      const pending = s.pending.has(id);
      if (pending !== tag.pending) {
        tag.pending = pending;
        tag.root.classList.toggle("pending", pending);
      }
    });
  }, -1);

  return null;
}
