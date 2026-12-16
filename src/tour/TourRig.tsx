import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import { Flight } from "./flight";
import { farm } from "../farm/state";
import { cueFeeder } from "../farm/pondClock";
import { heightAt } from "../land/terrain";
import { demonstration, storyLevel, storyOn } from "../story/now";
import { RTL, local } from "../story/lang";
import { deviceAnchors } from "../smart/Network";
import { annotate } from "./annotations";

// Labels follow the sensor currently shown in the device recording.
const pins: Record<string, [string,string,string]> = {
  filter: ["ghA.filterDp", "اختلاف فشار", "Pressure drop"],
  well: ["ghA.wellPump", "پمپ چاه", "Well pump"],
  irrigation: ["orchard.pump", "پمپ باغ", "Orchard pump"],
  cold: ["orchard.coldComp", "کمپرسور", "Compressor"],
  weather: ["weather.wind", "بادسنج", "Anemometer"],
  grain: ["grain.fan", "فن سیلو", "Silo fan"],
};

export function TourRig({ ready }: { ready: boolean }) {
  const camera = useThree(s => s.camera) as PerspectiveCamera;
  const set = useThree(s => s.set);
  const gl = useThree(s => s.gl);
  const anchors = useMemo(() => deviceAnchors(), []);
  const flight = useMemo(() => new Flight(matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  const rig = useMemo(() => ({
    point: new Vector3(), pin: null as HTMLElement | null, pose: [] as number[], clearance: 1.5, overlay: null as HTMLCanvasElement | null,
  }), []);
  // Install after the free camera's MapControls have released the same slot.
  useEffect(() => {
    set({ controls: flight as never });
    return () => set({ controls: null });
  }, [set, flight]);

  useFrame((_, dt) => {
    if (!ready) {
      flight.opening(camera);
      return;
    }
    const { step, clip } = demonstration;
    if (!step) return;
    const shot = demonstration.shot;
    if (!shot) return;
    const pose = shot.pose;
    const combine = shot.track === "combine" && farm.combine;
    const dx = combine ? combine.x - 123 : 0, dz = combine ? combine.z - 38 : 0;
    if (rig.pose !== pose) {
      if (step === "aeration" && shot.topic === 5) cueFeeder();
      flight.flyTo(camera, pose, dx, dz, shot.via, shot.minWidth);
      rig.clearance = Math.min(shot.minHeight ?? 1.5, camera.position.y - heightAt(camera.position.x,camera.position.z));
      rig.pose = pose;
      dt = 0;
    }
    if (demonstration.paused) return;
    const arrived = flight.advance(camera, dt, dx, dz);
    const floor = heightAt(camera.position.x, camera.position.z);
    rig.clearance = Math.max(rig.clearance, Math.min(shot.minHeight ?? 1.5, camera.position.y-floor));
    camera.position.y = Math.max(camera.position.y, floor + rig.clearance);
    camera.near = MathUtils.clamp((camera.position.y - floor) * .02, .05, 5);
    camera.updateProjectionMatrix();
    if (arrived && demonstration.arrive) {
      demonstration.arrive();
      demonstration.arrive = undefined;
    }
    rig.overlay ??= gl.domElement.closest(".presentation")?.querySelector(".annotation") ?? null;
    const layer = shot.overlay;
    camera.updateMatrixWorld();
    if (rig.overlay) {
      rig.overlay.hidden = !arrived || !layer;
      if (arrived && layer) annotate(rig.overlay,camera,layer);
    }
    rig.pin ??= gl.domElement.closest(".presentation")?.querySelector(".device-pin") ?? null;
    const tag = rig.pin;
    if (!tag) return;
    const focus = pins[clip];
    const at = focus && anchors.get(focus[0]);
    if (!at || !arrived) { tag.hidden = true; return; }
    const p = rig.point.copy(at).project(camera);
    tag.hidden = Math.abs(p.x) > .67 || Math.abs(p.y) > .68 || Math.abs(p.z) > 1;
    if (tag.hidden) return;
    tag.style.left = (p.x + 1) * 50 + "%";
    tag.style.top = (1 - p.y) * 50 + "%";
    const on = storyOn(focus[0]), level = storyLevel(focus[0]);
    let status = "";
    if (on !== undefined) status = RTL ? (on ? "روشن" : "خاموش") : (on ? "On" : "Off");
    if (level !== undefined) status = local(Math.round(level * 100) + "%");
    if (clip === "filter") status = local("0.62 bar");
    const text = focus[RTL ? 1 : 2] + (status ? " · " + status : "");
    if (tag.textContent !== text) tag.textContent = text;
  }, -2);
  return null;
}
