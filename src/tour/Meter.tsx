import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { type Mesh, CanvasTexture, SRGBColorSpace } from "three";
import { farmClock } from "../kit/clock";
import { RTL, local } from "../story/lang";

type Props = {
  position: [number,number,number];
  yaw?: number;
  width: number;
  title: [string,string];
  rows: string[] | ((seconds: number) => string[]);
};

/** An instrument LCD. Only allocate the texture when close enough to read. */
export function Meter({position, yaw=0, width, title, rows}: Props) {
  const panel = useRef<Mesh>(null!);
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512; canvas.height = 318;
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    return map;
  }, []);
  const last = useRef({tick:NaN,text:""});
  useEffect(() => () => texture.dispose(),[texture]);
  useFrame(({camera}) => {
    const node = panel.current;
    const p = node.matrixWorld.elements;
    const eye = camera.position;
    node.visible = Math.hypot(eye.x-p[12],eye.y-p[13],eye.z-p[14]) < Math.max(12,width*55);
    const tick = Math.floor(farmClock.t*4);
    if (!node.visible || tick === last.current.tick) return;
    last.current.tick = tick;
    const lines = typeof rows === "function" ? rows(farmClock.t) : rows;
    const name = title[RTL?0:1];
    const text = name + lines.join("|");
    if (text === last.current.text) return;
    last.current.text = text;
    const g = texture.image.getContext("2d")!;
    g.fillStyle="#13282d"; g.fillRect(0,0,512,318);
    g.fillStyle="#086453"; g.fillRect(9,9,494,74);
    g.fillStyle="white"; g.textAlign="center"; g.direction=RTL?"rtl":"ltr";
    g.font="bold 37px Vazirmatn, sans-serif"; g.fillText(name,256,57,465);
    g.direction="ltr";
    const dy = 213/lines.length;
    lines.forEach((s,i) => {
      g.fillStyle=i%2?"#cbebea":"#7ef6c2";
      g.font="bold "+Math.min(56,Math.floor(dy*.67))+"px Vazirmatn, monospace";
      g.fillText(local(s),256,90+dy*(i+.73),472);
    });
    texture.needsUpdate=true;
  });
  return <mesh ref={panel} position={position} rotation-y={yaw} name={"instrument-"+title[1]}>
    <planeGeometry args={[width,width*.62]}/>
    <meshBasicMaterial map={texture} toneMapped={false}/>
  </mesh>;
}
