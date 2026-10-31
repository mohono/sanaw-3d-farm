import * as THREE from "three";
import type { SiteFinish } from "../kit/site";

/** The greenhouse's small painted parts all share one mesh: their colour rides on the vertices. */
export const PAINTED: SiteFinish[] = ["red", "orange", "yellow", "green", "blue", "copper", "wood"];
export const paintMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 });
