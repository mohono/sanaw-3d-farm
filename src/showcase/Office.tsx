import { relay } from "../tour/instruments";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { type Mesh, type MeshBasicMaterial, SRGBColorSpace, TextureLoader, VideoTexture } from "three";
import { paintedTexture } from "../kit/signs";
import { LANG, RTL } from "../story/lang";
import { demonstration } from "../story/now";
import { hq } from "../estate/layout";
import { Meter } from "../tour/Meter";
import { amber, blue, Camera, ink, ivory, Motion, red, Rotor, Solid, Staff, Station, type Model, steel, teal } from "./model";

function Bench() {
  return <group position={[4.6,1.08,0]}>
    <Solid build={m=>{
      m.box(ink,0,.32,0,2.52,.68,.09);
      m.box(teal,0,.32,.053,2.45,.62,.025);
      for(const y of [.083,.54]) m.box(steel,0,y,.077,2.39,.025,.02);
      // Slotted humidity sensor and terminal pins.
      m.box(ivory,-1.035,.365,.122,.186,.266,.095);
      for(let i=0;i<5;i++) for(let j=0;j<4;j++) m.box(ink,-1.095+j*.04,.29+i*.038,.17,.025,.022,.005);
      for(let i=0;i<4;i++) m.rod(amber,[-1.095+i*.04,.128,.112],[-1.095+i*.04,.24,.112],.006);
      for(let i=0;i<2;i++) {
        const x=-.77+i*.18;
        m.box(blue,x,.34,.134,.15,.17,.12);
        m.box(steel,x,.205,.117,.15,.068,.07);
        for(let j=-1;j<2;j++) m.disc(ink,x+j*.045,.205,.154,.014,.006);
      }
      m.disc(ink,-.22,.33,.109,.232,.087);
      m.box(ink,.3,.28,.16,.46,.31,.29);
      m.box(steel,.3,.43,.16,.48,.033,.31);
      for(const s of [-1,1]){
        m.rod(s<0?red:ink,[.3+s*.14,.435,.235],[.3+s*.14,.55,.235],.031);
        m.rod(s<0?red:ink,[.3+s*.14,.55,.235],[.3+s*.14,.55,.06],.014);
        const x=.912+s*.153;
        m.box(ivory,x,.31,.13,.264,.35,.13);
        m.box(ink,x,.3,.21,.21,.072,.036);
        for(let j=-1;j<2;j++) m.box(amber,x+j*.063,.3,.231,.042,.041,.013);
        m.rod(ink,[x,.46,.135],[x,.76,.135],.016);
      }
    }}/>
    <Rotor at={[-.22,.33,.18]} rate={t=>Math.floor(t/8)*85+Math.max(0,t%8-3)*17}/>
    <Motion run={(g,t)=>{g.visible=relay(t);}}>
      <Solid lit build={m=>{m.ball("#72ffc5",-.77,.465,.194,.027); m.box("#8beabb",.3,.28,.307,.33,.087,.01);}}/>
    </Motion>
    <Meter position={[-.825,.93,0]} width={.81} station="relay" />
    <Meter position={[0,.93,0]} width={.79} station="power" />
    <Meter position={[.825,.93,0]} width={.81} station="gateway" />
    <Meter position={[.445,.114,.34]} width={.8} station="twin" />
  </group>;
}

// The office recordings open on the same dashboard. Use the actual map at 27s
// and the charts at 22s (19s in English) alongside the opening device grid.
const monitors = [
  { x: -1.38, screen: "monitor-map" },
  { x: 0, screen: "monitor-chart" },
  { x: 1.38, screen: "office-dashboards" },
];

// Reuse the guide's player on the monitor in close-up. The other displays
// keep their own dashboard captures, without three extra video decoders.
function ActiveScreen() {
  const screen = useRef<Mesh>(null!);
  const material = useRef<MeshBasicMaterial>(null!);
  const playback = useRef<VideoTexture | null>(null);
  useEffect(() => () => playback.current?.dispose(), []);
  useFrame(() => {
    const { step, subject, video } = demonstration;
    const monitor = monitors[subject - 1];
    const source = step === "platform" && monitor && video && !video.error ? video : undefined;
    if (playback.current?.image !== source) {
      playback.current?.dispose();
      const texture = source ? new VideoTexture(source) : null;
      if (texture) texture.colorSpace = SRGBColorSpace;
      material.current.map = playback.current = texture;
    }
    screen.current.visible = !!source && source.readyState >= source.HAVE_CURRENT_DATA;
    if (screen.current.visible) screen.current.position.x = monitor.x;
  });
  return <mesh ref={screen} name="sanaw-playback" position={[0,1.66,.005]} visible={false}>
    <planeGeometry args={[1.28,.8]}/>
    <meshBasicMaterial ref={material} toneMapped={false}/>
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
  for(const x of [3.775,4.6,5.425]) m.box(ink,x,2,-.057,.822,.55,.09);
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
    <Bench/>
  </Station>;
}
