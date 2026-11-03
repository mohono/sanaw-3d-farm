import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { farmClock } from "../kit/clock";
import { deviceAnchors } from "../smart/Network";
import { tour } from "../tour/state";
import { dock, momentNear } from "./clock";
import { badgeFor, stateAt, type DeviceId } from "./cues";
import { STORY_DEVICES } from "./devices";
import { MOMENTS } from "./moments";

// The farm's devices labelled while a platform moment plays: a small tag on a thin stem above each
// one, with its name, the product it is, and its state or reading as the recording has it. Plain
// DOM over the canvas, moved each frame after the camera has; its text is touched only on change.

type Tag = { root: HTMLDivElement; value: HTMLSpanElement; text: string; tone: string; shown: boolean; pending: boolean };

/** How high a tag's box stands above its device, px, so neighbours don't cover each other. */
const LIFT: Record<DeviceId, number> = { "water.flow": 64, "water.booster": 30, "water.pump": 40, "water.tank": 46, "water.station": 44, gateway: 36 };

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
  box.append(document.createElement("i"), name, value);
  if (dev?.product) {
    const product = document.createElement("small");
    product.textContent = dev.product;
    box.append(product);
  }
  root.append(box);
  layer.append(root);
  return { root, value, text: "", tone: "", shown: false, pending: false };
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
  const anchors = useMemo(deviceAnchors, []);
  const layer = useMemo(() => {
    const d = document.createElement("div");
    d.className = "story-tags";
    d.dir = "ltr";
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
    const span = momentNear(tour.time);
    const m = span && dock.open ? MOMENTS[span.id] : null;
    for (const [id, tag] of tags) if (!m || !m.tags.includes(id)) show(tag, false);
    if (!m || !span) return;
    const s = stateAt(m.rec.cues, THREE.MathUtils.clamp(tour.time - span.t0, 0, m.rec.duration));

    m.tags.forEach((id, i) => {
      const at = id === "cloud" ? v.set(...m.cloud) : anchors.get(id) && v.copy(anchors.get(id)!);
      if (!at) return;
      const tag = tags.get(id) ?? tags.set(id, make(id, layer)).get(id)!;
      v.project(camera);
      const x = ((v.x + 1) / 2) * size.width, y = ((1 - v.y) / 2) * size.height;
      // in front, on screen, and not under the dock
      const inView = v.z > -1 && v.z < 1 && x > 0 && y > 0 && y < size.height && x < (1 - dock.cover) * size.width - 12;
      show(tag, inView, i * 90);
      if (!inView) return;
      tag.root.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;

      const dev = STORY_DEVICES[id];
      const badge = badgeFor(id, s, m.kind, !!dev?.isSwitch);
      const text = badge?.text ?? dev?.reading?.(farmClock.t, s) ?? "";
      const tone = badge?.tone ?? (text ? "value" : "none");
      if (text !== tag.text) {
        tag.text = text;
        tag.value.textContent = text;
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
