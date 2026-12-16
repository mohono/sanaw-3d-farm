import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { type Mesh, SRGBColorSpace, TextureLoader, CanvasTexture } from "three";
import { paintedTexture } from "../kit/signs";
import { LANG, RTL } from "../story/lang";
import { paintOffice } from "../tour/officeScreen";
import { demonstration } from "../story/now";
import { hq } from "../estate/layout";
import { Camera, ink, ivory, Solid, Staff, Station, type Model, steel, teal } from "./model";
import {OfficeLink} from "../smart/Cabinet";

const monitors = [
  { x: -1.38, screen: "monitor-map" },
  { x: 0, screen: "monitor-chart" },
  { x: 1.38, screen: "office-dashboards" },
];

function ActiveScreen() {
  const screen = useRef<Mesh>(null!);
  const last = useRef("");
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width=960;
    canvas.height=600;
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    return map;
  },[]);
  useEffect(() => () => texture.dispose(),[texture]);
  useFrame(() => {
    const frame = demonstration.intro;
    screen.current.visible = !!frame;
    if (!frame || last.current === frame.dashboard.stamp) return;
    paintOffice(texture.image,frame);
    last.current = frame.dashboard.stamp;
    texture.needsUpdate = true;
  });
  return <mesh ref={screen} name="sanaw-playback" position={[0,1.66,.005]} visible={false}>
    <planeGeometry args={[1.28,.8]}/>
    <meshBasicMaterial map={texture} toneMapped={false}/>
  </mesh>;
}

function Screens() {
  const textures = useMemo(() => {
    const loader = new TextureLoader();
    return monitors.map(({ screen }) => {
      const map = loader.load(import.meta.env.BASE_URL + "platform/rec/" + LANG + "/light/" + screen + ".webp");
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 4;
      return map;
    });
  }, []);
  useEffect(() => () => textures.forEach(texture => texture.dispose()), [textures]);
  return <>{monitors.map(({ x, screen }, i) => (
    <mesh key={screen} name={"sanaw-" + screen} position={[x, 1.66, .002]}>
      <planeGeometry args={[1.28, .8]}/>
      <meshBasicMaterial map={textures[i]} toneMapped={false}/>
    </mesh>
  ))}</>;
}

function workstations(m: Model) {
  m.table(0, .94, .16, 4.65, 1);
  m.box("#ba8963", 0, .94, .16, 4.68, .067, 1.03);
  for (const { x } of monitors) {
    // Slim bezel, pedestal, keyboard and mouse.
    m.box(ink, x, 1.66, -.044, 1.345, .87, .084);
    m.box(ink, x, 1.15, -.095, .09, .35, .08);
    m.box(ink, x, .99, -.055, .44, .03, .255);
    m.box(teal, x, 1.24, 0, .06, .008, .004);
    m.box("#314147", x, .978, .42, 1.06, .008, .39);
    m.box(ink, x, 1, .41, .61, .034, .21);
    for(let i=0;i<14;i++) for(let j=0;j<4;j++) {
      m.box("#70818a", x-.266+i*.041, 1.02, .342+j*.044, .035, .012, .036);
    }
    m.ball(ink,x+.411,1.003,.42,.045,.03,.075);
  }
  for(const s of [-1,1]) {
    const x = s*2.03;
    m.box("#d8d6ca",x,.507,.16,.51,.846,.85);
    for(let j=0;j<3;j++) {
      m.box(ivory,x,.265+j*.25,.598,.49,.239,.04);
      m.box(ink,x,.329+j*.25,.626,.165,.018,.02);
    }
    // Low swivel chairs leave the central aisle and sightlines open.
    const seat = s*1.38;
    for(let j=0;j<5;j++) {
      const angle = j*Math.PI*.4;
      m.rod(ink,[seat,.285,1.16],[seat+.32*Math.cos(angle),.19,1.16+.32*Math.sin(angle)],.032);
    }
    m.rod(steel,[seat,.225,1.16],[seat,.61,1.16],.047);
    m.box(ink,seat,.61,1.16,.5,.1,.49);
    m.box("#23514f",seat,.9,1.405,.5,.53,.085);
  }
}

function interior(m: Model) {
  m.box("#c3c4bb",1,.15,3,14,.02,7.66);
  m.box("#e1e2d9",1,3.54,3,14,.1,7.66);
  m.box("#254849",1,1.84,-.77,14,3.44,.13);
  for (const x of [-6,8]) m.box(ivory,x,1.84,3,.1,3.44,7.66);
  for (const s of [-1,1]) {
    for(let j=0;j<17;j++) m.box(j%3 ? "#b8885d" : "#c99a6d",s*(2.28+j*.06),1.83,-.671,.044,3.37,.066);
  }
  m.box("#123639",0,2.685,-.636,3.98,.54,.11);
  for (const z of [.6,3.55,5.75]) m.box(ink,0,3.47,z,6,.06,.22);
  m.rod(ink,[-3.38,3.44,-.38],[-3.38,3.03,-.31],.038);
  workstations(m);
  // Diagnostics workbench and the adjacent network rack.
  m.table(4.6,1.08,0,2.68,1.05);
  m.box(ink,4.6,1.67,-.142,2.61,1.37,.085);
  m.box(ink,6.35,1.14,-.095,.69,1.96,.79);
  for(let i=0;i<11;i++) {
    m.box(steel,6.35,.34+i*.15,.31,.61,.117,.024);
    for(let j=0;j<8;j++) m.box(teal,6.105+j*.07,.34+i*.15,.335,.043,.045,.04);
  }
}

export function Office() {
  const { x0,x1,z0,z1 } = hq.office;
  const title = useMemo(() => paintedTexture(1280,160,canvas=>{
    const g = canvas.getContext("2d")!;
    g.clearRect(0,0,1280,160);
    g.fillStyle="#ecfff5";
    g.textAlign="center";
    g.font="bold 80px Vazirmatn, sans-serif";
    g.fillText(RTL ? "مرکز مدیریت مزرعهٔ ساناو" : "SANAW Farm Operations",640,105);
  }),[]);
  return <Station name="hq-operations" x={(x0+x1)/2} z={(z0+z1)/2}>
    <Solid build={interior}/>
    <Solid lit build={m=>{
      for(const z of [.6,3.55,5.75]) m.box("#fff6e2",0,3.435,z,5.94,.014,.17);
      m.box("#82e9be",0,2.406,-.63,3.96,.015,.048);
    }}/>
    <mesh position={[0,2.685,-.57]}>
      <planeGeometry args={[3.96,.495]}/>
      <meshBasicMaterial map={title} transparent toneMapped={false}/>
    </mesh>
    <Camera at={[-3.38,2.99,-.31]} yaw={.65}/>
    <Staff at={[-3.05,.16,.95]} role="manager" yaw={1.04}/>
    <Screens/>
    <ActiveScreen/>
    <OfficeLink/>
  </Station>;
}
