import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import { Flight } from "./flight";
import { farm } from "../farm/state";
import { groundAt, heightAt } from "../land/terrain";
import { demonstration } from "../story/now";
import { local, RTL } from "../story/lang";
import { circuit, slotAt, terminals, hat, fog } from "../smart/topology";
import { introScenes, target } from "./intro";
import { drawTransfer } from "./transfer";
import { annotate } from "./annotations";

export function TourRig({ ready }: { ready: boolean }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const set = useThree((s) => s.set);
  const gl = useThree((s) => s.gl);

  const flight = useMemo(() => new Flight(matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  const rig = useMemo(
    () => ({
      point: new Vector3(),
      pin: null as HTMLElement | null,
      pose: [] as number[],
      cabinet: "",
      clearance: 1.5,
      overlay: null as HTMLCanvasElement | null,
    }),
    [],
  );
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
    const { step, subject } = demonstration;
    if (!step) return;
    const shot = demonstration.shot;
    if (!shot) return;
    const pose = shot.pose;
    const combine = shot.track === "combine" && farm.combine;
    const dx = combine ? combine.x - 123 : 0,
      dz = combine ? combine.z - 38 : 0;
    const intro = step === "overview" ? introScenes[subject] : undefined;
    if (rig.pose !== pose) {
      const pan = !!shot.cabinet && !!rig.cabinet && shot.cabinet !== rig.cabinet && camera.position.y < 6;
      flight.flyTo(camera, pose, dx, dz, shot.via, shot.minWidth, pan, intro?.travel);
      rig.cabinet = shot.cabinet ?? "";
      rig.clearance = Math.min(
        shot.minHeight ?? 1.5,
        camera.position.y - heightAt(camera.position.x, camera.position.z),
      );
      rig.pose = pose;
      dt = 0;
    }
    if (demonstration.paused || document.hidden) return;
    const arrived = flight.advance(camera, dt, dx, dz);
    const floor = heightAt(camera.position.x, camera.position.z);
    rig.clearance = Math.max(rig.clearance, Math.min(shot.minHeight ?? 1.5, camera.position.y - floor));
    camera.position.y = Math.max(camera.position.y, floor + rig.clearance);
    camera.near = MathUtils.clamp((camera.position.y - floor) * 0.02, 0.05, 5);
    camera.updateProjectionMatrix();
    if (arrived && demonstration.arrive) {
      demonstration.arrive();
      demonstration.arrive = undefined;
    }
    rig.overlay ??= gl.domElement.closest(".presentation")?.querySelector(".annotation") ?? null;
    const layer = shot.overlay;
    camera.updateMatrixWorld();
    if (rig.overlay) {
      const transfer = intro && !layer && intro.view !== "fan" && intro.view !== "dashboard" && demonstration.intro;
      rig.overlay.hidden = !arrived || (!layer && !transfer);
      if (arrived && transfer) drawTransfer(rig.overlay, camera, transfer.time);
      if (arrived && layer) annotate(rig.overlay, camera, layer);
    }
    rig.pin ??= gl.domElement.closest(".presentation")?.querySelector(".device-pin") ?? null;
    const tag = rig.pin;
    if (!tag) return;
    const e = demonstration.event;
    const frame = demonstration.intro;
    let at = e && (terminals[e.active] ?? terminals[e.source]);
    if (shot.cabinet) {
      const { cab } = circuit(shot.cabinet);
      const [x, y] = slotAt(demonstration.walkthroughSlot ?? 0);
      at = [cab.x + x + 0.037, groundAt(cab.x, cab.z) + y + 0.051, cab.z + 0.207];
    } else if (intro && frame) {
      if (frame.view === "sensor") at = terminals[frame.channel];
      if (frame.view === "ethernet") at = frame.fog ? fog : hat;
      if (frame.view === "stream") at = fog;
      if (frame.view === "fan") at = terminals[target];
    }
    if (!arrived || !at) {
      tag.hidden = true;
      return;
    }
    const p = rig.point.set(at[0], at[1], at[2]).project(camera);
    tag.hidden = Math.abs(p.z) > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1;
    const inset = shot.cabinet ? Math.min(24, 8400 / gl.domElement.clientWidth) : 24;
    tag.style.left = MathUtils.clamp((1 + p.x) * 50, inset, 100 - inset) + "%";
    tag.style.top = MathUtils.clamp((1 - p.y) * 50, shot.cabinet ? 19 : 34, 81) + "%";
    const probe = frame?.flow ? (RTL ? "دبی‌سنج" : "Flow meter") : "DHT22";
    const text =
      intro && frame
        ? shot.cabinet
          ? demonstration.walkthroughSlot
            ? "ESP32  ·  EndDevice"
            : "AccessPoint  ·  LoRa"
          : frame.view === "sensor"
            ? frame.measured
              ? probe + "  ·  " + frame.value
              : probe
            : frame.view === "ethernet" || frame.view === "stream"
              ? frame.fog
                ? "Fog PC  ·  Ethernet"
                : "ESP32  ·  HAT"
              : frame.on
                ? "Relay  ·  ON"
                : "Relay  ·  OFF"
        : e && (e.phase < 4 || e.phase === 5 || e.phase === 6)
          ? e.value
          : "";
    if (!text) tag.hidden = true;
    tag.dataset.phase = String(e?.phase ?? subject);
    if (tag.textContent !== local(text)) tag.textContent = local(text);
  }, -2);
  return null;
}
