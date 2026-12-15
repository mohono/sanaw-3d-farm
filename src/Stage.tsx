import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, PerformanceMonitor } from "@react-three/drei";
import { Bloom, BrightnessContrast, ChromaticAberration, EffectComposer, HueSaturation, N8AO, Noise, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";
import * as THREE from "three";
import "./land/clouds";
import { camera, light, sky } from "./land/config";
import { Landscape } from "./land/Landscape";
import { SkyDome, sunDirection, uOffset } from "./land/SkyDome";
import { CameraRig } from "./CameraRig";
import { Wheat } from "./land/Wheat";
import { Verges } from "./land/Verges";
import { Trees } from "./land/Trees";
import { HayBales } from "./land/HayBales";
import { ForestStrips } from "./land/ForestStrips";
import { PowerLine } from "./land/PowerLine";
import { Fences } from "./land/Fences";
import { Orchard } from "./orchard/Orchard";
import { Greenhouse } from "./greenhouse/Greenhouse";
import { Road } from "./land/Road";
import { Traffic } from "./land/Traffic";
import { WindTurbines } from "./land/WindTurbines";
import { Settlements } from "./land/Settlements";
import { Birds } from "./land/Birds";
import { Water } from "./land/Water";
import { Railway } from "./land/Railway";
import { Cows } from "./land/Cows";
import { Apiary } from "./animal/Apiary";
import { Poultry } from "./animal/Poultry";
import { Dairy } from "./animal/Dairy";
import { road2 } from "./land/world";
import { DetailPatches } from "./land/DetailPatch";
import { Farm } from "./farm/Farm";
import { Estate } from "./estate/Estate";
import { Smart } from "./smart/Smart";
import { detectTier, refreshShadows, tickShadows, tierLocked, useOneMatrixUpdate, type Tier } from "./perf";
import { MAX_DPR, MAX_QUALITY, REAL } from "./real/flag";
import { TOUR } from "./tour/flag";
import { TourRig } from "./tour/TourRig";
import { LoadGate } from "./tour/LoadGate";
import { Part } from "./tour/Part";
import { Story } from "./story/Story";
import { STILL, TopDown } from "./tour/TopDown";

// the realistic version's own parts load only when it is on: the normal page doesn't carry them
const RealPost = lazy(() => import("./real/RealPost").then((m) => ({ default: m.RealPost })));
const RealExtras = lazy(() => import("./real/RealExtras").then((m) => ({ default: m.RealExtras })));

/**
 * The sun, placed exactly where it is in the photographed sky, so shadows agree with the photo.
 * Its shadow area follows the view centre and tightens as you zoom in; the (static) shadow map
 * is re-drawn only when the view has moved far enough or changed zoom band.
 */
function Sun({ tier }: { tier: Tier }) {
  const dir = useMemo(() => sunDirection(), []);
  const ref = useRef<THREE.DirectionalLight>(null);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3 } | null;
  const camera = useThree((s) => s.camera);
  const state = useRef({ center: new THREE.Vector3(1e9, 0, 0), half: 0 });
  const size = Number(new URLSearchParams(location.search).get("sunmap")) || (tier === "low" ? 2048 : 4096);

  useFrame(() => {
    const sun = ref.current;
    if (!sun || !controls) return;
    const target = controls.target;
    const half = THREE.MathUtils.clamp(2 ** Math.ceil(Math.log2(camera.position.distanceTo(target) * 1.1)), 64, 512);
    const st = state.current;
    if (st.center.distanceTo(target) < st.half * 0.3 && half === st.half) return;
    st.center.set(Math.round(target.x / 16) * 16, target.y, Math.round(target.z / 16) * 16);
    st.half = half;
    sun.position.copy(st.center).addScaledVector(dir, 900);
    sun.target.position.copy(st.center);
    sun.target.updateMatrixWorld();
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -half;
    cam.right = cam.top = half;
    cam.updateProjectionMatrix();
    refreshShadows();
  });

  return (
    <directionalLight
      ref={ref}
      intensity={light.sunIntensity}
      color={light.sunColor}
      castShadow
      shadow-mapSize={[size, size]}
      shadow-camera-near={100}
      shadow-camera-far={2200}
      shadow-bias={-0.0003}
      shadow-normalBias={0.08}
    />
  );
}

/**
 * The sun never moves, so the shadow map is drawn once rather than every frame,
 * and redrawn only when content arrives (the first seconds, or when trees finish loading).
 */
function StaticShadows() {
  const gl = useThree((s) => s.gl);
  useOneMatrixUpdate();
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    refreshShadows();
    // late arrivals (procedural trees) also call refreshShadows(); this is a safety net
    const timers = [500, 2000, 6000, 15000].map((ms) => setTimeout(() => refreshShadows(), ms));
    return () => timers.forEach(clearTimeout);
  }, [gl]);
  useFrame(() => {
    tickShadows(gl);
    if (import.meta.env.DEV) (window as unknown as { __frames: number }).__frames = ((window as unknown as { __frames?: number }).__frames ?? 0) + 1;
  });
  return null;
}

/** On light GPUs, draw at most 30 frames a second; the wind still reads smoothly. */
function FrameCap({ fps }: { fps: number }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const id = setInterval(() => document.visibilityState === "visible" && invalidate(), 1000 / fps);
    return () => clearInterval(id);
  }, [fps, invalidate]);
  return null;
}

/**
 * The tour's drawn resolution, as a share of the screen's (chosen by the user on 2026-11-02): it saves about 11 ms a frame
 * on a GTX 950M at 1080p, for a little softness in the finest repeated lines. The camera's frame blending gives back most of
 * the sharpness. `?scale=` tries others.
 */
const TOUR_SCALE = Number(new URLSearchParams(location.search).get("scale")) || 0.83;

/** The first seconds after load are shader compiles and arriving content, not the GPU's real pace (ms). */
const SETTLE_MS = 15000;
/**
 * The light tier's frame rates for giving up pixels, and for taking them back (it is capped at 30 fps, so the
 * usual 40 could never be met). The scene moves slowly, so sharpness wins down to a real slideshow: an Intel HD 530
 * holds 10.8 fps at full 1080p against 15.2 at 75%. Full resolution costs about 30% of the frame rate, so 14 fps
 * at 75% still clears the lower bound after stepping up, and the two can't chase each other.
 */
const LOW_BOUNDS: [number, number] = [9, 14];
/** After this many drops in resolution it stays down, rather than pulsing between sharp and soft. */
const MAX_DROPS = 2;

/** The hero shot: real photographed sky and horizon, matched sun and haze, the land, and a camera-feed finish. */
export function Stage({ onReady }: { onReady?: () => void }) {
  const chroma = useMemo(() => new THREE.Vector2(0.0006, 0.0004), []);
  const [tier, setTier] = useState<Tier>(detectTier);
  const [dpr, setDpr] = useState(1);
  const drops = useRef(0);
  const low = tier === "low";
  return (
    <Canvas
      shadows
      dpr={MAX_QUALITY ? MAX_DPR : TOUR ? TOUR_SCALE : dpr}
      frameloop={low ? "demand" : "always"}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      camera={{ position: camera.position, fov: camera.fov, near: 0.5, far: 12000 }}
      onCreated={({ scene, gl, camera }) => {
        if (import.meta.env.DEV) Object.assign(window, { __camera: camera });
        // the haze starts beyond the estate and its tree belt (994 and 1098 m deep in the opening view), so all of it is clear
        scene.fog = new THREE.Fog(sky.haze, 1100, 2700);
        if (import.meta.env.DEV) Object.assign(window, { __gl: gl, __scene: scene, __tier: tier, __THREE: THREE });
      }}
    >
      {/* if the GPU struggles: first the light tier, at no more than full resolution, and only then fewer pixels */}
      <PerformanceMonitor
        bounds={(rate) => (low ? LOW_BOUNDS : rate > 100 ? [60, 100] : [40, 60])}
        onIncline={() => {
          if (drops.current < MAX_DROPS) setDpr((d) => Math.min(low ? 1 : 1.5, d + 0.25));
        }}
        onDecline={() => {
          if (performance.now() < SETTLE_MS) return;
          if (!low) {
            if (tierLocked()) return;
            setTier("low");
            setDpr((d) => Math.min(1, d));
          } else if (dpr > 0.75) {
            drops.current++;
            setDpr(dpr - 0.25);
          }
        }}
      />
      {low && <FrameCap fps={30} />}
      <StaticShadows />
      <Suspense fallback={null}>
        <Part name="sky"><SkyDome /></Part>
        {/* image-based light from the same panorama, turned to match the dome */}
        <Environment files={REAL ? "/hdri/goegap_1k.hdr" : "/hdri/straw_1k.hdr"} environmentIntensity={REAL ? 0.78 : 0.7} environmentRotation={[0, -uOffset * Math.PI * 2 + Math.PI / 2, 0]} />
        <Sun tier={tier} />
        <Part name="land"><Landscape onReady={onReady} /></Part>
        <Part name="wheat"><Wheat /></Part>
        <Part name="farm"><Farm tier={tier} /></Part>
        <Part name="verges"><Verges /></Part>
        <Part name="trees"><Trees /></Part>
        <Part name="bales"><HayBales /></Part>
        <Part name="forests"><ForestStrips /></Part>
        <Part name="power"><PowerLine /></Part>
        <Part name="fences"><Fences /></Part>
        <Part name="orchard"><Orchard /></Part>
        <Part name="greenhouse"><Greenhouse tier={tier} /></Part>
        <Part name="estate"><Estate /></Part>
        <Part name="smart"><Smart /></Part>
        <Part name="road"><Road /></Part>
        <Part name="traffic"><Traffic lead /></Part>
        <Part name="road2"><Road line={road2} /></Part>
        <Part name="traffic2"><Traffic line={road2} /></Part>
        <Part name="water"><Water /></Part>
        <Part name="railway"><Railway /></Part>
        {TOUR ? <Part name="cows"><Cows /></Part> : <Part name="livestock"><Dairy tier={tier} /></Part>}
        {!TOUR && <Part name="beekeeping"><Apiary tier={tier} /></Part>}
        {!TOUR && <Part name="poultry"><Poultry tier={tier} /></Part>}
        <Part name="turbines"><WindTurbines /></Part>
        <Part name="settlements"><Settlements /></Part>
        <Part name="birds"><Birds /></Part>
        <Part name="detail"><DetailPatches /></Part>
        {REAL && <Part name="extras"><RealExtras /></Part>}
        {REAL ? (
          <RealPost />
        ) : low ? (
          <EffectComposer multisampling={0}>
            <SMAA />
            <ToneMapping mode={ToneMappingMode.NEUTRAL} />
            <HueSaturation saturation={0.16} />
            <BrightnessContrast brightness={0.025} contrast={0.03} />
            <Vignette offset={0.3} darkness={0.28} />
            <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.1} />
          </EffectComposer>
        ) : (
          <EffectComposer multisampling={0}>
            <N8AO halfRes quality="performance" aoRadius={3} intensity={1.4} distanceFalloff={1} />
            <SMAA />
            <Bloom luminanceThreshold={0.92} intensity={0.35} mipmapBlur />
            <ToneMapping mode={ToneMappingMode.NEUTRAL} />
            <HueSaturation saturation={0.16} />
            <BrightnessContrast brightness={0.025} contrast={0.03} />
            <ChromaticAberration offset={chroma} radialModulation modulationOffset={0.35} />
            <Vignette offset={0.3} darkness={0.28} />
            <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.1} />
          </EffectComposer>
        )}
        {/* last in the boundary: it mounts once everything above it has, and then warms the tour up */}
        {TOUR && !STILL && <LoadGate />}
      </Suspense>
      {STILL ? <TopDown /> : TOUR ? <TourRig /> : <CameraRig />}
      {TOUR && <Story />}
    </Canvas>
  );
}
