import { Pass } from "postprocessing";
import * as THREE from "three";
import { viewShift } from "../kit/viewShift";

// Temporal anti-aliasing. The camera is nudged by a fraction of a pixel each frame, and every pixel
// blends with where it was last frame, clamped to its neighbours' colours so moving machines leave
// no trails. Thin wires, greenhouse steel and hedges stop crawling, which is what a real camera's
// sensor gives for free, and the biggest single difference between a game's image and video's.

const vertex = /* glsl */ `varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }`;

const resolve = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tInput, tHistory, tDepth;
uniform mat4 uInvVP, uPrevVP;
uniform vec2 uTexel;
uniform float uBlend;

vec3 toY(vec3 c) { return vec3(0.25*c.r + 0.5*c.g + 0.25*c.b, 0.5*c.r - 0.5*c.b, -0.25*c.r + 0.5*c.g - 0.25*c.b); }
vec3 fromY(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
// tame very bright pixels, so one sparkling highlight can't flicker through the blend
vec3 tame(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 untame(vec3 c) { return c / max(1e-4, 1.0 - max(c.r, max(c.g, c.b))); }

void main() {
  vec3 cur = tame(texture2D(tInput, vUv).rgb);
  float depth = texture2D(tDepth, vUv).r;

  // where was this point in the previous frame?
  vec4 w = uInvVP * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  w /= w.w;
  vec4 q = uPrevVP * w;
  vec2 prev = q.xy / q.w * 0.5 + 0.5;

  // the colours round this pixel bound what its history may be
  vec3 m1 = vec3(0.0), m2 = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 c = toY(tame(texture2D(tInput, vUv + vec2(float(x), float(y)) * uTexel).rgb));
    m1 += c; m2 += c * c;
  }
  m1 /= 9.0; m2 /= 9.0;
  vec3 sd = sqrt(max(vec3(0.0), m2 - m1 * m1));
  vec3 lo = m1 - sd * 1.15, hi = m1 + sd * 1.15;

  float blend = uBlend;
  if (prev.x < 0.0 || prev.x > 1.0 || prev.y < 0.0 || prev.y > 1.0) blend = 0.0;
  vec3 hist = toY(texture2D(tHistory, prev).rgb);
  vec3 histC = clamp(hist, lo, hi);
  // history that had to be clamped a long way is stale (a machine passed here): trust it less
  float off = length((hist - histC) / max(sd + 0.002, vec3(0.002)));
  blend *= 1.0 - smoothstep(0.5, 3.0, off) * 0.5;
  vec3 res = mix(toY(cur), histC, blend);
  gl_FragColor = vec4(fromY(res), 1.0);
}`;

const output = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tResolved;
uniform vec2 uTexel;
uniform float uSharpen;
vec3 untame(vec3 c) { return c / max(1e-4, 1.0 - max(c.r, max(c.g, c.b))); }
void main() {
  vec3 c = texture2D(tResolved, vUv).rgb;
  vec3 n = texture2D(tResolved, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tResolved, vUv - vec2(0.0, uTexel.y)).rgb
         + texture2D(tResolved, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tResolved, vUv - vec2(uTexel.x, 0.0)).rgb;
  // history softens; give back what a camera's in-body sharpening would, without ringing on hard edges
  vec3 s = c + (c - n * 0.25) * uSharpen;
  s = clamp(s, min(c, n * 0.25) * 0.9, max(c, n * 0.25) * 1.1);
  gl_FragColor = vec4(untame(clamp(s, 0.0, 0.999)), 1.0);
}`;

// Halton(2, 3): even coverage of the pixel over a short cycle
const halton = (i: number, b: number) => {
  let f = 1, r = 0;
  while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); }
  return r;
};
const JITTER = Array.from({ length: 8 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5] as const);

export class TAAPass extends Pass {
  private cam: THREE.PerspectiveCamera;
  private rt: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private index = 0;
  private frame = 0;
  private resolveMat: THREE.ShaderMaterial;
  private outputMat: THREE.ShaderMaterial;
  private prevVP = new THREE.Matrix4();
  private fresh = true;

  constructor(cam: THREE.PerspectiveCamera) {
    super("TAAPass");
    this.cam = cam;
    this.needsDepthTexture = true;
    const opts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false } as const;
    this.rt = [new THREE.WebGLRenderTarget(4, 4, opts), new THREE.WebGLRenderTarget(4, 4, opts)];
    this.resolveMat = new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: resolve, depthTest: false, depthWrite: false,
      uniforms: {
        tInput: { value: null }, tHistory: { value: null }, tDepth: { value: null },
        uInvVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() },
        uTexel: { value: new THREE.Vector2() }, uBlend: { value: 0.88 },
      },
    });
    this.outputMat = new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: output, depthTest: false, depthWrite: false,
      uniforms: { tResolved: { value: null }, uTexel: { value: new THREE.Vector2() }, uSharpen: { value: 0.55 } },
    });
    this.fullscreenMaterial = this.resolveMat;
  }

  setDepthTexture(t: THREE.Texture) {
    this.resolveMat.uniforms.tDepth.value = t;
  }

  setSize(w: number, h: number) {
    for (const r of this.rt) r.setSize(w, h);
    this.resolveMat.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.outputMat.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.fresh = true;
  }

  /** Call once a frame before the scene is drawn: shifts the camera by a fraction of a pixel. */
  jitter(width: number, height: number) {
    const [x, y] = JITTER[this.frame++ % JITTER.length];
    this.cam.setViewOffset(width, height, x + viewShift.x * width, y, width, height);
  }

  render(renderer: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget | null) {
    const u = this.resolveMat.uniforms;
    const [cur, last] = this.index ? [this.rt[1], this.rt[0]] : [this.rt[0], this.rt[1]];
    u.tInput.value = input.texture;
    u.tHistory.value = last.texture;
    u.uInvVP.value.multiplyMatrices(this.cam.matrixWorld, this.cam.projectionMatrixInverse);
    u.uPrevVP.value.copy(this.prevVP);
    u.uBlend.value = this.fresh ? 0 : 0.88;
    this.fullscreenMaterial = this.resolveMat;
    renderer.setRenderTarget(cur);
    renderer.render(this.scene, this.camera);

    this.outputMat.uniforms.tResolved.value = cur.texture;
    this.fullscreenMaterial = this.outputMat;
    renderer.setRenderTarget(this.renderToScreen ? null : output);
    renderer.render(this.scene, this.camera);

    this.prevVP.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse);
    this.index ^= 1;
    this.fresh = false;
  }

  dispose() {
    for (const r of this.rt) r.dispose();
    this.resolveMat.dispose();
    this.outputMat.dispose();
    super.dispose();
  }
}
