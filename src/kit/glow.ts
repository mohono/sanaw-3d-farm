import * as THREE from "three";

// Light you can see at golden hour, without real lights (each costs every material a little):
// soft beams from work lamps and floodlights, drawn additively and faded along their length
// and toward their silhouette so no hard cone edge shows; warm pools on the ground under the
// yard lights; and soft dark patches under parked things. Alpha lives in the vertices, so none
// of it needs a texture.

/** A unit disc (diameter 1, in the ground plane) whose vertex alpha falls from 1 in the middle to 0 at the rim. */
export function softDisc(alpha = [1, 0.92, 0.7, 0.35, 0], rings = [0, 0.3, 0.55, 0.78, 1], n = 28) {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  rings.forEach((r, k) => {
    for (let i = 0; i < (k ? n : 1); i++) {
      const a = (i / n) * Math.PI * 2;
      pos.push(Math.cos(a) * r * 0.5, 0, Math.sin(a) * r * 0.5);
      col.push(1, 1, 1, alpha[k]);
    }
  });
  const at = (k: number, i: number) => (k ? 1 + (k - 1) * n + (i % n) : 0);
  for (let i = 0; i < n; i++) idx.push(0, at(1, i + 1), at(1, i));
  for (let k = 1; k < rings.length - 1; k++)
    for (let i = 0; i < n; i++) idx.push(at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k, i), at(k + 1, i + 1), at(k + 1, i));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}

/** A dark patch material (for softDisc) at the given strength. */
export const shadowPatch = (opacity: number) =>
  new THREE.MeshBasicMaterial({ color: "#000", vertexColors: true, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });

/** A warm light pool material (for softDisc): added onto the ground. */
export const lightPool = (color: THREE.ColorRepresentation, opacity: number) =>
  new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });

/** An open cone along +x from its apex end (radius r0 at x = 0) to radius r1 at x = len, carrying how far along each vertex is. */
export function beamGeometry(len: number, r0: number, r1: number, sides = 18) {
  const g = new THREE.CylinderGeometry(r1, r0, len, sides, 6, true).rotateZ(-Math.PI / 2).translate(len / 2, 0, 0);
  const p = g.getAttribute("position"), along = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) along[i] = p.getX(i) / len;
  g.setAttribute("along", new THREE.BufferAttribute(along, 1));
  return g;
}

/** The beam's look: brightest at the lamp, gone by the far end, faint where the cone is seen edge-on. */
export function beamMaterial(color: THREE.ColorRepresentation, intensity: number) {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, intensity: { value: intensity } },
    vertexShader: /* glsl */ `
      attribute float along;
      varying float vAlong;
      varying vec3 vN;
      varying vec3 vV;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vAlong = along;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = cameraPosition - wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform float intensity;
      varying float vAlong;
      varying vec3 vN;
      varying vec3 vV;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float face = abs(dot(normalize(vN), normalize(vV)));
        float a = pow(1.0 - vAlong, 1.7) * smoothstep(0.0, 0.06, vAlong) * face * face * intensity;
        gl_FragColor = vec4(color * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Tag an object so the machines' shadow pass leaves it out (light has no shadow). */
export function noMovingShadow(o: THREE.Object3D) {
  o.userData.noMovingShadow = true;
  return o;
}

/** One lamp's glare: where it is, which way the lamp faces, how big its glow is (metres). */
export type GlareSpot = { p: [number, number, number]; n: [number, number, number]; size: number };

/** The lamps' glare points (each nudged off its lens so the housing does not hide it). */
export function glareGeometry(spots: GlareSpot[]) {
  const pos: number[] = [], dir: number[] = [], size: number[] = [];
  for (const s of spots) {
    const n = new THREE.Vector3(...s.n).normalize();
    pos.push(s.p[0] + n.x * 0.12, s.p[1] + n.y * 0.12, s.p[2] + n.z * 0.12);
    dir.push(n.x, n.y, n.z);
    size.push(s.size);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("dir", new THREE.Float32BufferAttribute(dir, 3));
  g.setAttribute("size", new THREE.Float32BufferAttribute(size, 1));
  return g;
}

/**
 * Glare round lit lamps, so they read as on without a bloom pass: a hot core in a soft halo,
 * full when the lamp faces the camera and gone when it faces away. `scale` (pixels per metre at
 * one metre) is set from the viewport each frame.
 */
export function glareMaterial(color: THREE.ColorRepresentation, intensity: number) {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, intensity: { value: intensity }, scale: { value: 800 } },
    vertexShader: /* glsl */ `
      attribute vec3 dir;
      attribute float size;
      uniform float scale;
      varying float vFace;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * dir);
        float face = max(dot(n, normalize(-mv.xyz)), 0.0);
        vFace = face * face;
        gl_PointSize = clamp(size * scale / -mv.z, 0.0, 160.0);
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform float intensity;
      varying float vFace;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float r = max(1.0 - d, 0.0);
        float a = pow(r, 1.8) * 0.32 + pow(r, 7.0) * 1.3;
        gl_FragColor = vec4(color * a * vFace * intensity, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
