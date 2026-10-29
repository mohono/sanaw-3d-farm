import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { sky } from "./config";

const loader = new THREE.TextureLoader();
const load = (url: string) => {
  const t = loader.load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  return t;
};

/** Offset that turns the panorama so `sky.forwardU` lands straight ahead (−z). */
export const uOffset = sky.forwardU - 0.25;

/** World direction of the photographed sun, using the same mapping as the dome. */
export function sunDirection() {
  const az = (sky.sunU - 0.5 - uOffset) * Math.PI * 2;
  // the dome squeezes the photo vertically; the light follows where the sun now appears,
  // but never lower than a few degrees so the land still gets long, low shadows
  const e = THREE.MathUtils.degToRad(Math.max(6, sky.sunElevation / sky.squeeze));
  return new THREE.Vector3(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)).normalize();
}

/**
 * The real photographed sky and horizon on a huge inverted sphere.
 * Inside the window the hero camera can see, it shows a sharp 8k crop; elsewhere a
 * light 2k panorama. Just below the horizon the photo melts into the haze colour, so
 * the modelled ground and the photographed one meet without a seam.
 */
export function SkyDome() {
  const material = useMemo(() => {
    const c = sky.crop;
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uPano: { value: load("/sky/pano.jpg") },
        uCrop: { value: load("/sky/horizon.jpg") },
        uOffset: { value: uOffset },
        uCrop0: { value: new THREE.Vector4(c.u0, c.u1, c.e0, c.e1) },
        uHaze: { value: new THREE.Color(sky.haze) },
        uSqueeze: { value: sky.squeeze },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize((modelMatrix * vec4(position, 0.0)).xyz);
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
          gl_Position.z = gl_Position.w; // always on the far plane
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uPano, uCrop;
        uniform float uOffset;
        uniform vec4 uCrop0;
        uniform vec3 uHaze;
        uniform float uSqueeze;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float u = fract(atan(d.z, d.x) / 6.2831853 + 0.5 + uOffset);
          float eWorld = degrees(asin(clamp(d.y, -1.0, 1.0)));
          // the photo's trees stood a few hundred metres from its camera; squeeze the band above
          // the horizon so they read as a distant forest line from our high viewpoint
          float eDeg = eWorld > 0.0 ? min(eWorld * uSqueeze, 89.0) : eWorld;
          vec3 col = texture2D(uPano, vec2(u, eDeg / 180.0 + 0.5)).rgb;
          vec2 cuv = vec2((u - uCrop0.x) / (uCrop0.y - uCrop0.x), (eDeg - uCrop0.z) / (uCrop0.w - uCrop0.z));
          if (cuv.x > 0.0 && cuv.x < 1.0 && cuv.y > 0.0 && cuv.y < 1.0) {
            float edge = min(min(cuv.x, 1.0 - cuv.x) * 12.0, min(cuv.y, 1.0 - cuv.y) * 12.0);
            col = mix(col, texture2D(uCrop, cuv).rgb, clamp(edge, 0.0, 1.0));
          }
          // below the horizon the photo dissolves into haze where our ground takes over
          col = mix(uHaze, col, smoothstep(-1.6, 0.15, eWorld));
          // aerial perspective: the far horizon sits in the same warm haze as our land
          col = mix(col, uHaze, (1.0 - smoothstep(0.0, 5.0, eWorld)) * 0.5);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
  }, []);

  // the sky is "at infinity": keep the dome centred on the camera wherever it goes
  const dome = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => dome.current?.position.copy(camera.position));

  return (
    <mesh ref={dome} material={material} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[5000, 64, 32]} />
    </mesh>
  );
}
