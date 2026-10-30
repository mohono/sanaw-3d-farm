import * as THREE from "three";

// Shadows for things that move. The sun's shadow map is drawn once and kept (the sun never
// moves, and redrawing thousands of trees every frame would cost too much), so machines can't
// cast into it. They get their own small map instead: an orthographic view from the sun that
// sees only the machines (the MOVING layer), fitted round them every frame. At this 6° sun a
// combine throws a shadow ten times its height, so this matters more than its size suggests.
// Materials that should receive these shadows opt in with receiveMovingShadow(); the light
// chunk then dims the sun's light wherever a machine stands between it and the surface.

/** The render layer machines are on (as well as the default one). */
export const MOVING = 1;

/** Shared by reference with every opted-in material. */
export const movingShadow = {
  map: { value: null as THREE.Texture | null },
  matrix: { value: new THREE.Matrix4() },
  /** x: on, y: texel size, z: depth bias, w: strength */
  params: { value: new THREE.Vector4(0, 1 / 2048, 0.0004, 0.92) },
};

const pars = /* glsl */ `
#ifdef MOVING_SHADOW
uniform sampler2D uMovMap;
uniform mat4 uMovMat;
uniform vec4 uMovParams;
/** Depth from the RGBA packing MeshDepthMaterial writes (three's packing chunk isn't in lit shaders). */
float movUnpack(const in vec4 v) {
  return dot(v, vec4(255.0 / 256.0 / vec3(1.0, 256.0, 65536.0), 1.0 / 16777216.0));
}
/** Share of the sun reaching a point (view space, with its normal) past the moving machines. */
float movingShade(vec3 viewPos, vec3 viewNormal) {
  if (uMovParams.x < 0.5) return 1.0;
  vec3 p = viewPos + viewNormal * 0.04;
  vec3 wp = transpose(mat3(viewMatrix)) * (p - viewMatrix[3].xyz);
  vec4 c = uMovMat * vec4(wp, 1.0);
  vec3 q = c.xyz / c.w * 0.5 + 0.5;
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
  float d = q.z - uMovParams.z;
  vec2 o = vec2(uMovParams.y * 0.8);
  float lit = step(d, movUnpack(texture2D(uMovMap, q.xy + vec2(-o.x, -o.y)))) + step(d, movUnpack(texture2D(uMovMap, q.xy + vec2(o.x, -o.y))))
    + step(d, movUnpack(texture2D(uMovMap, q.xy + vec2(-o.x, o.y)))) + step(d, movUnpack(texture2D(uMovMap, q.xy + vec2(o.x, o.y))));
  return mix(1.0, lit * 0.25, uMovParams.w);
}
#endif
`;

THREE.ShaderChunk.lights_pars_begin += pars;
// once per pixel: the sun is cut off, and (as a machine this big also hides part of the low sky
// next to it) the skylight is dimmed a little, the way the cloud shadows dim it
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin
  .replace("vec3 geometryNormal = normal;", "vec3 geometryNormal = normal;\n#ifdef MOVING_SHADOW\nfloat movLight = movingShade( geometryPosition, geometryNormal );\n#endif")
  .replace(
    "getDirectionalLightInfo( directionalLight, directLight );",
    "getDirectionalLightInfo( directionalLight, directLight );\n\t\t#ifdef MOVING_SHADOW\n\t\tdirectLight.color *= movLight;\n\t\t#endif",
  );
THREE.ShaderChunk.lights_fragment_end += "\n#ifdef MOVING_SHADOW\nreflectedLight.indirectDiffuse *= mix( 1.0, movLight, 0.4 );\n#endif\n";

/**
 * Let a material receive the machines' shadows. Call it after the material's own
 * onBeforeCompile is set: it chains onto it.
 */
export function receiveMovingShadow<T extends THREE.Material>(m: T): T {
  m.defines = { ...(m.defines ?? {}), MOVING_SHADOW: "" };
  const prev = m.onBeforeCompile;
  // three.js tells programs apart by the onBeforeCompile source, and this wrapper's source is the
  // same for every material: keep the material's own key, or they would all share one program
  const key = m.customProgramCacheKey.call(m);
  m.customProgramCacheKey = () => key + "|moving";
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.uMovMap = movingShadow.map;
    sh.uniforms.uMovMat = movingShadow.matrix;
    sh.uniforms.uMovParams = movingShadow.params;
  };
  return m;
}

/** Put an object and everything under it on the moving layer (it still draws normally). */
export function markMoving(o: THREE.Object3D) {
  o.traverse((c) => {
    c.layers.enable(MOVING);
    c.castShadow = false; // never into the static map: it would leave a ghost where the machine was
  });
}

/** What the map must cover this frame: machines register a centre and radius each frame. */
const casters: { x: number; y: number; z: number; r: number }[] = [];
export function castMovingShadow(x: number, y: number, z: number, r: number) {
  casters.push({ x, y, z, r });
}

export class MovingShadowPass {
  readonly target: THREE.WebGLRenderTarget;
  private cam = new THREE.OrthographicCamera(-20, 20, 20, -20, 200, 440);
  // depth packed into an ordinary colour target, as three.js's own shadow maps do (sampling a
  // depth texture directly read back wrong on some drivers)
  private override = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  private white = new THREE.Color(1, 1, 1);
  private clear = new THREE.Color();
  private frame = 0;

  constructor(
    private sun: THREE.Vector3,
    size: number,
    private every = 1,
  ) {
    this.target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    this.cam.layers.set(MOVING);
  }

  render(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
    if (!casters.length) {
      movingShadow.params.value.x = 0;
      return;
    }
    if (this.frame++ % this.every !== 0) {
      casters.length = 0;
      return;
    }
    // fit the view round every caster this frame
    let cx = 0, cy = 0, cz = 0;
    for (const c of casters) (cx += c.x), (cy += c.y), (cz += c.z);
    cx /= casters.length;
    cy /= casters.length;
    cz /= casters.length;
    let half = 4;
    for (const c of casters) half = Math.max(half, Math.hypot(c.x - cx, c.y - cy, c.z - cz) + c.r + 2);
    casters.length = 0;
    const cam = this.cam;
    cam.left = cam.bottom = -half;
    cam.right = cam.top = half;
    cam.position.set(cx, cy, cz).addScaledVector(this.sun, 320);
    cam.lookAt(cx, cy, cz);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    movingShadow.matrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    // claimed here rather than when built: React may build a pass twice and keep only one
    movingShadow.map.value = this.target.texture;
    movingShadow.params.value.y = 1 / this.target.width;
    movingShadow.params.value.x = 1;
    movingShadow.params.value.z = 0.06 / (cam.far - cam.near);

    const prevTarget = gl.getRenderTarget(), prevOverride = scene.overrideMaterial, prevBg = scene.background, prevAlpha = gl.getClearAlpha();
    gl.getClearColor(this.clear);
    scene.overrideMaterial = this.override;
    scene.background = null;
    gl.setRenderTarget(this.target);
    gl.setClearColor(this.white, 1); // packed depth 1: nothing in the way
    gl.clear(true, true, false);
    gl.render(scene, cam);
    gl.setRenderTarget(prevTarget);
    gl.setClearColor(this.clear, prevAlpha);
    scene.overrideMaterial = prevOverride;
    scene.background = prevBg;
  }
}
