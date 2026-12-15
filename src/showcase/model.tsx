import { useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { farmClock } from "../kit/clock";
import { drum, tint, tube, V } from "../kit/geo";
import { Near } from "../kit/scene";
import { figureGeometry, NECK, peopleMaterial, STAFF } from "../kit/people";
import { groundAt } from "../land/terrain";

export type XYZ = [number, number, number];
export const ink = "#1c3038", steel = "#99afb2", ivory = "#e9eee4", teal = "#08766e", amber = "#ffb527", red = "#e54727", blue = "#1c7bb2";

// A station's fixed detail, including its wiring and hardware, is a single draw.
export class Model {
  parts: THREE.BufferGeometry[] = [];
  add(c: string, g: THREE.BufferGeometry) { this.parts.push(tint(g, c)); }
  box(c: string, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0) {
    this.add(c, new THREE.BoxGeometry(w,h,d).rotateZ(roll).translate(x,y,z));
  }
  rod(c: string, a: XYZ, b: XYZ, r = .02, end = r) {
    this.add(c, tube(V(...a), V(...b), r, 12, end));
  }
  ball(c: string, x: number, y: number, z: number, w: number, h = w, d = w, roll = 0) {
    this.add(c, new THREE.SphereGeometry(1,10,7).scale(w,h,d).rotateZ(roll).translate(x,y,z));
  }
  disc(c: string, x: number, y: number, z: number, r: number, width: number) {
    this.add(c, drum(x,y,z,r,width));
  }
  post(x: number, y: number, z: number) {
    this.box(ink,x,.055,z,.38,.11,.38);
    this.rod(steel,[x,0,z],[x,y,z],.042);
  }
  table(x: number, y: number, z: number, w: number, d: number) {
    this.box(steel,x,y-.055,z,w,.11,d);
    for(const a of [-1,1]) for(const b of [-1,1]) {
      this.box(ink,x+a*(w/2-.08),y/2,z+b*(d/2-.08),.065,y,.065);
    }
  }
}

export function Solid({ build, lit = false }: { build: (m:Model)=>void; lit?: boolean }) {
  const geo = useMemo(() => {
    const m = new Model();
    build(m);
    return mergeGeometries(m.parts);
  }, [build]);
  return <mesh geometry={geo} receiveShadow>
    {lit ? <meshBasicMaterial vertexColors toneMapped={false}/> : <meshStandardMaterial vertexColors roughness={.63}/>}
  </mesh>;
}

export function Motion({ run, children, at = [0,0,0] }: { run:(g:THREE.Group,t:number)=>void; children:ReactNode; at?:XYZ }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => { if(ref.current) run(ref.current,farmClock.t); });
  return <group ref={ref} position={at}>{children}</group>;
}

export function Station({ name, x, z, y, r = 52, children }: { name:string; x:number; z:number; y?:number; r?:number; children:ReactNode }) {
  return <Near rect={{x0:x,x1:x,z0:z,z1:z}} r={r}>
    <group name={name} position={[x,y ?? groundAt(x,z),z]}>{children}</group>
  </Near>;
}

export function Staff({ at, yaw, role }: { at:XYZ; yaw:number; role:keyof typeof STAFF }) {
  const { body, head } = useMemo(() => figureGeometry(role==="mechanic"?"point":"tablet",STAFF[role]),[role]);
  const material = peopleMaterial();
  return <group position={at} rotation-y={yaw}>
    <mesh geometry={body} material={material}/>
    <Motion at={[0,NECK,0]} run={(g,t)=>{g.rotation.y=.23*Math.sin(t*1.2); g.rotation.z=-.12+.09*Math.sin(t*2);}}>
      <mesh geometry={head} material={material}/>
    </Motion>
  </group>;
}

export function Camera({ at, yaw=0, tilt=.22 }: { at:XYZ; yaw?:number; tilt?:number }) {
  return <Motion at={at} run={(g,t)=>{g.rotation.set(tilt,yaw+.25*Math.sin(t*1.1),0,"YXZ");}}>
    <Solid build={m=>{
      m.box(ivory,0,0,0,.24,.21,.38);
      m.box(ink,0,0,.192,.21,.18,.018);
      m.box(ivory,0,.12,.04,.27,.03,.49);
      m.disc(steel,0,0,.205,.08,.04);
      m.disc(ink,0,0,.232,.068,.018);
      m.disc(blue,0,0,.244,.041,.01);
      m.ball(red,.086,-.063,.21,.013);
    }}/>
  </Motion>;
}

export function Rotor({ at, rate, size=1 }: { at:XYZ; rate:(t:number)=>number; size?:number }) {
  return <group position={at} scale={size}>
    <Motion run={(g,t)=>{g.rotation.z=rate(t);}}>
      <Solid build={m=>{
        for(let i=0;i<5;i++){
          const a=i*Math.PI*2/5;
          m.ball(steel,.104*Math.cos(a),.104*Math.sin(a),0,.09,.037,.014,a+.31);
        }
        m.disc(ink,0,0,.014,.055,.05);
      }}/>
    </Motion>
  </group>;
}

// Evenly spaced, deterministic particles. The stream can follow a shared process phase.
export function Stream({ count, color, radius, move }: { count:number; color:string; radius:number; move:(o:THREE.Object3D,i:number,t:number)=>void }) {
  const ref=useRef<THREE.InstancedMesh>(null);
  const o=useMemo(()=>new THREE.Object3D(),[]);
  useFrame(()=>{
    const mesh=ref.current;
    if(!mesh) return;
    for(let parent=mesh.parent;parent;parent=parent.parent) if(!parent.visible) return;
    for(let i=0;i<count;i++){
      move(o,i,farmClock.t);
      o.updateMatrix();
      mesh.setMatrixAt(i,o.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  });
  return <instancedMesh ref={ref} args={[undefined,undefined,count]} frustumCulled={false}>
    <icosahedronGeometry args={[radius,0]}/><meshBasicMaterial color={color}/>
  </instancedMesh>;
}
