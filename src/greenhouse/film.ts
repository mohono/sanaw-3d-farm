import * as THREE from "three";
import { sunDirection } from "../land/SkyDome";

/** The film: nearly clear when looked through, milky toward edge-on, glowing where it stands between you and the low sun. */
export function filmMaterial(a0: number, a1: number) {
  const m = new THREE.MeshStandardMaterial({ color: "#f2f5ee", roughness: 0.22, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 0.8 });
  const sun = sunDirection();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFilmSun = { value: sun };
    sh.uniforms.uFilmA = { value: new THREE.Vector2(a0, a1) };
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uFilmSun;\nuniform vec2 uFilmA;")
      .replace(
        "#include <opaque_fragment>",
        `{
          vec3 fv = normalize(vViewPosition);
          float grazing = pow(1.0 - abs(dot(normalize(vNormal), fv)), 3.0);
          float glow = pow(max(dot(-fv, normalize((viewMatrix * vec4(uFilmSun, 0.0)).xyz)), 0.0), 6.0);
          diffuseColor.a = clamp(mix(uFilmA.x, uFilmA.y, grazing) + glow * 0.22, 0.0, 1.0);
          outgoingLight += vec3(1.0, 0.74, 0.46) * glow * 0.55;
        }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `gh-film-${a0}-${a1}`;
  return m;
}
