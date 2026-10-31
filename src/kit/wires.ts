import * as THREE from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";

// Overhead wires and fence strands, shared by everything on the estate that hangs a wire: the
// power lines, the pole lines and the fences. A wire is drawn a pixel or so wide so it never
// breaks up, which is right close up but far too heavy from a distance, where a real wire all
// but disappears. So each wire fades and thins with its distance from the camera, per pixel in
// the shader, and all of a line's wires are one draw.

export type WireLook = {
  color: THREE.ColorRepresentation;
  /** width in pixels, close up */
  width: number;
  opacity: number;
  /** distances (m) where the fade starts and where it reaches `min` (a fraction of the opacity) */
  near?: number;
  far?: number;
  min?: number;
};

/** A wire material: a constant-pixel line whose opacity and width fall away with distance. */
export function wireMaterial({ color, width, opacity, near = 140, far = 900, min = 0.16 }: WireLook) {
  const m = new LineMaterial({ color: new THREE.Color(color).getHex(), linewidth: width, transparent: true, opacity, worldUnits: false });
  m.fog = true;
  m.uniforms.uFade = { value: new THREE.Vector3(near, far, min) };
  m.vertexShader = m.vertexShader
    .replace("uniform float linewidth;", "uniform float linewidth;\nuniform vec3 uFade;\nvarying float vWireFade;")
    .replace(
      "offset *= linewidth;",
      "float wireT = smoothstep( uFade.x, uFade.y, length( ( ( position.y < 0.5 ) ? start : end ).xyz ) );\n\t\t\t\toffset *= linewidth * mix( 1.0, 0.55, wireT );",
    )
    .replace(
      "#include <fog_vertex>",
      "#include <fog_vertex>\n\t\t\tvWireFade = mix( 1.0, uFade.z, smoothstep( uFade.x, uFade.y, length( mvPosition.xyz ) ) );",
    );
  m.fragmentShader = m.fragmentShader
    .replace("uniform float opacity;", "uniform float opacity;\nvarying float vWireFade;")
    .replace("gl_FragColor = vec4( diffuseColor.rgb, alpha );", "gl_FragColor = vec4( diffuseColor.rgb, alpha * vWireFade );");
  return m;
}

/** All the given polylines as one line object (each consecutive pair of points is a segment). */
export function wireObject(lines: THREE.Vector3[][], material: LineMaterial) {
  const pos: number[] = [];
  for (const line of lines) for (let i = 0; i < line.length - 1; i++) pos.push(...line[i].toArray(), ...line[i + 1].toArray());
  const geo = new LineSegmentsGeometry();
  geo.setPositions(pos);
  const obj = new LineSegments2(geo, material);
  obj.computeLineDistances();
  obj.frustumCulled = false; // one object spans the whole line: never cull it whole
  return obj;
}
