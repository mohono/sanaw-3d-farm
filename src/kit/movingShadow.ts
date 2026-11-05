import * as THREE from "three";

// Shadows for things that move. The sun's shadow map is drawn once and kept (the sun never
// moves, and redrawing thousands of trees every frame would cost too much), so machines can't
// cast into it. They get their own small map instead: an atlas of orthographic views from the
// sun that see only the machines (the MOVING layer), one tile fitted tightly round each machine
// every frame. (One view round all of them would spread its texels over hundreds of metres, and
// the machines would shade themselves in blocks.) Seen along the sun's rays a shadow lies right
// behind what casts it, so however far it falls, its tile only has to cover the machine. At this
// 6° sun a combine throws a shadow ten times its height, so this matters more than its size suggests.
// Materials that should receive these shadows opt in with receiveMovingShadow(); the light
// chunk then dims the sun's light wherever a machine stands between it and the surface.

/** The render layer machines are on (as well as the default one). */
export const MOVING = 1;

/** Shared by reference with every opted-in material. */
export const movingShadow = {
  map: { value: null as THREE.Texture | null },
  /** one view per atlas tile */
  matrices: { value: Array.from({ length: 6 }, () => new THREE.Matrix4()) },
  /** the sun's direction (world, unit), for the slope-scaled offset */
  sun: { value: new THREE.Vector3(0, 1, 0) },
  /** x: tiles in use, y: texel size in the atlas, z: depth bias, w: strength */
  params: { value: new THREE.Vector4(0, 1 / 2048, 0.0004, 0.92) },
};

const pars = /* glsl */ `
#ifdef MOVING_SHADOW
uniform sampler2D uMovMap;
uniform mat4 uMovMats[6];
uniform vec4 uMovParams;
uniform vec3 uMovSun;
/** Depth from the RGBA packing MeshDepthMaterial writes (three's packing chunk isn't in lit shaders). */
float movUnpack(const in vec4 v) {
  return dot(v, vec4(255.0 / 256.0 / vec3(1.0, 256.0, 65536.0), 1.0 / 16777216.0));
}
/** Share of the sun reaching a point (view space, with its normal) past the moving machines. */
float movingShade(vec3 viewPos, vec3 viewNormal) {
  if (uMovParams.x < 0.5) return 1.0;
  // pushed off the surface along its normal, further the more edge-on it is to the low sun
  mat3 toWorld = transpose(mat3(viewMatrix));
  float slope = 1.0 - abs(dot(toWorld * viewNormal, uMovSun));
  vec3 p = viewPos + viewNormal * (0.03 + 0.09 * slope);
  vec3 wp = toWorld * (p - viewMatrix[3].xyz);
  float d0 = uMovParams.z, e = uMovParams.y * 4.0, lit = 1.0;
  vec2 o = vec2(uMovParams.y * 0.8);
  // the darkest of the tiles this point falls in (a machine can stand in another's shadow)
  for (int i = 0; i < int(uMovParams.x); i++) {
    vec4 c = uMovMats[i] * vec4(wp, 1.0);
    vec3 q = c.xyz / c.w * 0.5 + 0.5;
    if (q.x < e || q.x > 1.0 - e || q.y < e || q.y > 1.0 - e || q.z > 1.0) continue;
    vec2 uv = (q.xy + vec2(mod(float(i), 3.0), floor(float(i) / 3.0))) * vec2(1.0 / 3.0, 0.5);
    float d = q.z - d0;
    float t = step(d, movUnpack(texture2D(uMovMap, uv + vec2(-o.x, -o.y)))) + step(d, movUnpack(texture2D(uMovMap, uv + vec2(o.x, -o.y))))
      + step(d, movUnpack(texture2D(uMovMap, uv + vec2(-o.x, o.y)))) + step(d, movUnpack(texture2D(uMovMap, uv + vec2(o.x, o.y))));
    lit = min(lit, t * 0.25);
  }
  return mix(1.0, lit, uMovParams.w);
}
#endif
`;

// (patched once: a hot reload runs this module again, and the chunks are three's globals)
if (!THREE.ShaderChunk.lights_pars_begin.includes("movingShade(")) {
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
}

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
    sh.uniforms.uMovMats = movingShadow.matrices;
    sh.uniforms.uMovParams = movingShadow.params;
    sh.uniforms.uMovSun = movingShadow.sun;
  };
  return m;
}

/** Put an object and everything under it on the moving layer (it still draws normally). */
export function markMoving(o: THREE.Object3D) {
  o.traverse((c) => {
    if (c.userData.noMovingShadow) return void c.layers.disable(MOVING);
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
    // three tiles across and two up: a size that divides by both, so the tiles land on whole texels
    const s = Math.round(size / 6) * 6;
    this.target = new THREE.WebGLRenderTarget(s, s, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    this.cam.layers.set(MOVING);
    movingShadow.sun.value.copy(sun).normalize();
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
    // claimed here rather than when built: React may build a pass twice and keep only one
    movingShadow.map.value = this.target.texture;
    const size = this.target.width, tileW = size / 3, tileH = size / 2, count = Math.min(casters.length, movingShadow.matrices.value.length);
    movingShadow.params.value.y = 1 / size;
    movingShadow.params.value.x = count;
    movingShadow.params.value.z = 0.06 / (this.cam.far - this.cam.near);

    // the lights join the machines' layer, so this pass sees the same lights as the picture: otherwise
    // three's light setup changes twice a frame, and every lit material looks its shader up again
    if (this.frame % 60 === 1) scene.traverse((o) => (o as THREE.Light).isLight && o.layers.enable(MOVING));
    // with the lights in view, a pending redraw of the sun's static map would happen here, seen
    // through this camera's layer (machines only): keep it for the picture's own render
    const prevShadowUpdate = gl.shadowMap.needsUpdate;
    gl.shadowMap.needsUpdate = false;
    // the matrices are brought up to date once, not again for every tile
    scene.updateMatrixWorld();
    const prevAuto = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false;
    const prevTarget = gl.getRenderTarget(), prevOverride = scene.overrideMaterial, prevBg = scene.background, prevAlpha = gl.getClearAlpha();
    gl.getClearColor(this.clear);
    scene.overrideMaterial = this.override;
    scene.background = null;
    gl.setClearColor(this.white, 1); // packed depth 1: nothing in the way
    this.target.scissorTest = false;
    gl.setRenderTarget(this.target);
    gl.clear(true, true, false);
    // one tile round each machine
    const cam = this.cam;
    this.target.scissorTest = true;
    for (let i = 0; i < count; i++) {
      const c = casters[i], half = c.r + 1;
      cam.left = cam.bottom = -half;
      cam.right = cam.top = half;
      cam.position.set(c.x, c.y, c.z).addScaledVector(this.sun, 320);
      cam.lookAt(c.x, c.y, c.z);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      movingShadow.matrices.value[i].multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      const tx = (i % 3) * tileW, ty = Math.floor(i / 3) * tileH;
      this.target.viewport.set(tx, ty, tileW, tileH);
      this.target.scissor.set(tx, ty, tileW, tileH);
      gl.setRenderTarget(this.target); // (applies the tile)
      gl.render(scene, cam);
    }
    casters.length = 0;
    scene.matrixWorldAutoUpdate = prevAuto;
    gl.shadowMap.needsUpdate = prevShadowUpdate;
    gl.setRenderTarget(prevTarget);
    gl.setClearColor(this.clear, prevAlpha);
    scene.overrideMaterial = prevOverride;
    scene.background = prevBg;
  }
}
