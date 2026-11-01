import { BlendFunction, Effect, EffectAttribute } from "postprocessing";
import * as THREE from "three";
import { uOffset } from "../land/SkyDome";

// Aerial perspective: light lost and gained along the air between the camera and each pixel. The
// haze thins with height, is a little bluer in what it removes, and takes its colour from the
// photographed sky in that same direction, so it is warm toward the sun, cool away from it, and
// the land melts into the real horizon instead of into one fixed haze colour.

const fragment = /* glsl */ `
uniform mat4 uInvVP;
uniform vec3 uCam;
uniform vec3 uSun;
uniform sampler2D uPano;
uniform float uOffset;
uniform float uDensity;
uniform float uScale;
uniform float uGlow;
uniform float uHorizonElev;

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  if (depth >= 0.999999) { outputColor = inputColor; return; }
  vec4 w = uInvVP * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec3 p = w.xyz / w.w;
  vec3 d = p - uCam;
  float L = length(d);
  vec3 v = d / L;

  // optical depth through air whose density falls off exponentially with height
  float h0 = max(uCam.y, 0.0);
  float a = exp(-h0 / uScale);
  float k = abs(d.y) < 0.5 ? 1.0 : uScale * (1.0 - exp(-d.y / uScale)) / d.y;
  float od = uDensity * a * k * L;
  vec3 T = exp(-od * vec3(0.92, 1.0, 1.14));

  // the modelled land ends: dissolve it fully into the horizon before its edge can show
  float edge = max(abs(p.x), abs(p.z));
  T *= 1.0 - smoothstep(1850.0, 2460.0, edge);

  // what the air glows with: the sky at this azimuth, just above the horizon's tree line
  float u = fract(atan(v.z, v.x) / 6.2831853 + 0.5 + uOffset);
  vec3 sky = textureLod(uPano, vec2(u, uHorizonElev / 180.0 + 0.5), 4.0).rgb;
  // and forward scatter round the sun (Henyey-Greenstein)
  float mu = dot(v, uSun);
  float g = 0.72;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
  vec3 air = sky + vec3(1.0, 0.72, 0.46) * uGlow * hg;

  outputColor = vec4(inputColor.rgb * T + air * (1.0 - T), inputColor.a);
}`;

export class AerialEffect extends Effect {
  private cam: THREE.PerspectiveCamera;
  constructor(cam: THREE.PerspectiveCamera, sun: THREE.Vector3, pano: THREE.Texture) {
    super("AerialEffect", fragment, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, THREE.Uniform>([
        ["uInvVP", new THREE.Uniform(new THREE.Matrix4())],
        ["uCam", new THREE.Uniform(new THREE.Vector3())],
        ["uSun", new THREE.Uniform(sun.clone())],
        ["uPano", new THREE.Uniform(pano)],
        ["uOffset", new THREE.Uniform(uOffset)],
        ["uDensity", new THREE.Uniform(2.6e-4)],
        ["uScale", new THREE.Uniform(420)],
        ["uGlow", new THREE.Uniform(0.018)],
        ["uHorizonElev", new THREE.Uniform(8)],
      ]),
    });
    this.cam = cam;
  }
  update() {
    const c = this.cam;
    const inv = this.uniforms.get("uInvVP")!.value as THREE.Matrix4;
    inv.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse);
    (this.uniforms.get("uCam")!.value as THREE.Vector3).setFromMatrixPosition(c.matrixWorld);
  }
}
