import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Bloom, ChromaticAberration, EffectComposer, N8AO, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";
import * as THREE from "three";
import { sunDirection } from "../land/SkyDome";
import { AerialEffect } from "./AerialEffect";
import { MAX_QUALITY } from "./flag";
import { LookEffect } from "./LookEffect";
import { TAAPass } from "./TAAPass";

/** Dev only: leave effects out by name, for timing them one by one, e.g. `?nofx=ao,taa`. */
const NOFX = new Set(import.meta.env.DEV ? (new URLSearchParams(location.search).get("nofx")?.split(",") ?? []) : []);

// The realistic version's image chain, in the order light actually meets the sensor: contact
// shadows, the air, the camera's own blending of frames, then its colour and its lens.

export function RealPost() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const chroma = useMemo(() => new THREE.Vector2(0.0004, 0.00028), []);

  const pano = useMemo(() => {
    const t = new THREE.TextureLoader().load(import.meta.env.BASE_URL + "sky/real_pano.jpg");
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.wrapS = THREE.RepeatWrapping;
    return t;
  }, []);
  const aerial = useMemo(() => new AerialEffect(camera, sunDirection(), pano), [camera, pano]);
  const look = useMemo(() => new LookEffect(), []);
  const taa = useMemo(() => new TAAPass(camera), [camera]);

  useEffect(() => () => {
    camera.clearViewOffset();
    aerial.dispose();
    taa.dispose();
  }, [camera, aerial, taa]);

  useFrame(() => {
    // the air replaces the materials' own distance fog, without recompiling a single shader
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.near = 1e8;
      scene.fog.far = 2e8;
    }
    // a fraction of a drawn pixel, whatever the resolution
    if (!NOFX.has("taa")) taa.jitter(size.width * dpr, size.height * dpr);
  }, -5);

  return (
    <EffectComposer multisampling={0}>
      {NOFX.has("ao") ? <></> : <N8AO halfRes quality={MAX_QUALITY ? "high" : "performance"} aoRadius={3.5} intensity={1.6} distanceFalloff={1} />}
      {NOFX.has("aerial") ? <></> : <primitive object={aerial} />}
      {NOFX.has("taa") ? <></> : <primitive object={taa} />}
      {NOFX.has("bloom") ? <></> : <Bloom luminanceThreshold={1.0} intensity={0.18} mipmapBlur />}
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <primitive object={look} />
      <ChromaticAberration offset={chroma} radialModulation modulationOffset={0.4} />
      <Vignette offset={0.32} darkness={0.2} />
      <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.055} />
    </EffectComposer>
  );
}
