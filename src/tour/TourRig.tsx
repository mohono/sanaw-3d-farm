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

const clipViews: Record<string, number[]> = {
  ghRefill: [56.6,6.6,87.6,46,1.6,78,50], hubBooster: [-52.6,2.8,206.8,-56.6,1.8,212,51],

  ghCo2: [73.8,3.2,120.4,78.6,1.8,113.4,52], ghHeat: [59.6,2.35,113.4,59.3,1.75,110,49],
  orFrost: [-176,3.4,-101.6,-181,3.8,-107.6,53],
  pivotSoil: [-135,80,287,-175,1,224,53], pivot: [-135,80,287,-175,1,224,53],
};

// Each label follows a physical controller or probe in the model.
const pins: Record<string, [string, string, string]> = {
  ghFilter: ["ghA.filterDp", "اختلاف فشار", "Pressure drop"],
  ghFert: ["ghA.dosing", "تزریق کود", "Dosing"],
  ghRefill: ["ghA.wellPump", "پمپ چاه", "Well pump"],
  hubBooster: ["water.booster", "بوستر پمپ", "Booster"],
  ghCool: ["ghA.fan1", "تهویه", "Ventilation"],
  orEt: ["orchard.pump", "پمپ آبیاری", "Irrigation pump"],
  orCold: ["orchard.coldComp", "کمپرسور", "Compressor"],
  pivotSoil: ["maize.pivot", "پیوت", "Pivot"],
  wxMonitor: ["weather.wind", "بادسنج", "Anemometer"],
  grainAir: ["grain.fan", "فن سیلو", "Silo fan"],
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
    const pose = clipViews[clip] ?? shot.pose;
    const combine = shot.track === "combine" && farm.combine;
    const dx = combine ? combine.x - 123 : 0, dz = combine ? combine.z - 38 : 0;
    if (rig.pose !== pose) {
      if (step === "aeration" && shot.topic === 5) cueFeeder();
      flight.flyTo(camera, pose, dx, dz, pose === shot.pose ? shot.via : undefined);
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
    const at = focus && anchors.get(clip === "ghCool" ? "ghA.f13" : focus[0]);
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
    if (clip === "ghFilter" && demonstration.state?.reading) status = local(demonstration.state.reading.split(" · ").at(-1)!);
    const text = focus[RTL ? 1 : 2] + (status ? " · " + status : "");
    if (tag.textContent !== text) tag.textContent = text;
  }, -2);
  return null;
}
