import { Suspense, useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import { Bloom, ChromaticAberration, EffectComposer, N8AO, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";
import * as THREE from "three";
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
import { Orchard } from "./land/Orchard";
import { Greenhouse } from "./land/Greenhouse";

/** The sun, placed exactly where it is in the photographed sky, so shadows agree with the photo. */
function Sun() {
  const pos = useMemo(() => sunDirection().multiplyScalar(900), []);
  return (
    <directionalLight
      position={pos}
      intensity={light.sunIntensity}
      color={light.sunColor}
      castShadow
      shadow-mapSize={[4096, 4096]}
      shadow-camera-left={-450}
      shadow-camera-right={450}
      shadow-camera-top={450}
      shadow-camera-bottom={-450}
      shadow-camera-near={100}
      shadow-camera-far={2200}
      shadow-bias={-0.0003}
      shadow-normalBias={0.08}
    />
  );
}

/** The hero shot: real photographed sky and horizon, matched sun and haze, the land, and a camera-feed finish. */
export function Stage() {
  const chroma = useMemo(() => new THREE.Vector2(0.0006, 0.0004), []);
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ antialias: false }}
      camera={{ position: camera.position, fov: camera.fov, near: 1, far: 12000 }}
      onCreated={({ scene, gl }) => {
        scene.fog = new THREE.Fog(sky.haze, 380, 2400);
        if (import.meta.env.DEV) Object.assign(window, { __gl: gl, __scene: scene });
      }}
    >
      <Suspense fallback={null}>
        <SkyDome />
        {/* image-based light from the same panorama, turned to match the dome */}
        <Environment files="/hdri/straw_1k.hdr" environmentIntensity={0.6} environmentRotation={[0, -uOffset * Math.PI * 2 + Math.PI / 2, 0]} />
        <Sun />
        <Landscape />
        <Wheat />
        <Verges />
        <Trees />
        <HayBales />
        <ForestStrips />
        <PowerLine />
        <Fences />
        <Orchard />
        <Greenhouse />
        <EffectComposer multisampling={4}>
          <N8AO halfRes aoRadius={3} intensity={1.4} distanceFalloff={1} />
          <Bloom luminanceThreshold={0.92} intensity={0.35} mipmapBlur />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
          <ChromaticAberration offset={chroma} radialModulation modulationOffset={0.35} />
          <Vignette offset={0.3} darkness={0.42} />
          <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.14} />
        </EffectComposer>
      </Suspense>
      <CameraRig />
    </Canvas>
  );
}
