import { Near } from "../kit/scene";
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { BackSide, Color, Fog, MathUtils } from "three";
import { Meter } from "../tour/Meter";
import { Camera, Motion, Rotor, Solid, Stream, amber, blue, ink, ivory, steel, teal, type Model } from "../showcase/model";
import { dock, pond, pondCentre, reservoir } from "./layout";
import { population, tip } from "./fishSim";
import { pondAt } from "./pondSim";
import { pondTime } from "./pondClock";

const deck = reservoir.crest + .06;
const chemistry = dock.x+3, biomass = dock.x+7.35;

function lab(m: Model) {
  for (const x of [chemistry,biomass]) {
    m.rod(steel,[x,deck,186.87],[x,4.35,186.87],.048);
    m.box(ivory,x,4,186.91,1.39,.94,.18);
    m.box(teal,x,4.48,186.97,1.46,.06,.47);
    m.box(ink,x,4,187,1.3,.86,.06);
  }
  m.box(steel,chemistry,3.43,187.33,1.45,.06,.52);
  m.box(steel,chemistry,3.05,187.33,1.4,.78,.5);
  for (const [i,c] of [teal,blue,amber,"#dd7e59","#a9db7c"].entries()) {
    const x = chemistry-.48+i*.235;
    m.rod(ivory,[x,3.46,187.39],[x,3.68,187.39],.052);
    m.rod(c,[x,3.46,187.39],[x,3.62,187.39],.054);
    m.rod(ink,[x,3.68,187.39],[x,3.73,187.39],.055);
    m.rod(ink,[x,3.9,186.82],[x,2.4,186.28],.012);
    m.rod(steel,[x,2.4,186.28],[x,1.56,186.28],.046);
    m.rod(c,[x,2.32,186.28],[x,2.46,186.28],.053);
  }
  // Waterproof camera and a one-metre calibration rail with 10 cm ticks.
  m.rod(steel,[tip-.1,deck,188.7],[tip+.34,deck,188.7],.047);
  m.rod(steel,[tip+.34,deck,188.7],[tip+.34,1.58,188.7],.043);
  m.rod(ink,[tip-.6,3,188.45],[tip+.34,2.5,188.7],.023);
  m.box(ink,-31.6,1.19,187.6,1.06,.08,.04);
  for (let i=0;i<=10;i++) m.box(i%5 ? ivory : amber,-32.1+i*.1,1.22,187.628,.019,i%5 ? .055 : .13,.015);
  for(const x of [-32.1,-31.1]) m.rod(steel,[x,1,187.6],[x,1.2,187.6],.022);
}

function filter(m: Model) {
  m.box(steel,-51,2,198,3.5,.18,2.3);
  for(const x of [-52.4,-49.6]) for(const z of [197.2,198.8]) m.rod(ink,[x,0,z],[x,2,z],.085);
  for(const x of [-52,-50.5]) {
    m.rod(teal,[x,2.08,197.7],[x,4,197.7],.61);
    m.ball(teal,x,4,197.7,.61,.27,.61);
    for(const y of [2.4,3.75]) m.rod(steel,[x,y,197.7],[x,y+.08,197.7],.625);
    m.rod(ink,[x,3,197.7],[x,3,198.75],.096);
    m.disc(ink,x,3.47,198.36,.205,.15);
    m.disc(ivory,x,3.47,198.44,.18,.01);
    m.box(ink,x-.03,3.51,198.46,.013,.155,.01,.59);
  }
  m.rod(ink,[-52,3,198.75],[-49,3,198.75],.1);
  m.rod(ink,[-49,3,198.75],[-49,3,197.7],.1);
  m.rod(blue,[-49,3,197.7],[-46,3,197.7],.119);
  m.rod(blue,[-46,3,197.7],[-46,2.86,197.7],.12);
  m.rod(ink,[-46,1.4,196.7],[-46,3.35,196.7],.1);
  m.rod(ink,[-46,3.35,196.7],[-52,3.35,196.7],.1);
  m.disc(blue,-49.73,2.39,198.37,.29,.85);
  m.box(steel,-49.66,3.81,198.25,1.01,.68,.15);
}

function Underwater({base}: {base:number}) {
  const scene = useThree(s => s.scene);
  const surface = reservoir.water+base;
  const air = useMemo(() => scene.fog, [scene]);
  const haze = useMemo(() => new Fog(new Color("#266a70"),.6,13),[]);
  useEffect(() => () => { if(scene.fog === haze) scene.fog=air; },[air,haze,scene]);
  useFrame(({camera}) => {
    const {x,y,z} = camera.position;
    const wet = x>pond.x0 && x<pond.x1 && z>pond.z0 && z<pond.z1 && y<surface;
    if (wet) {
      haze.far = MathUtils.lerp(40,13,MathUtils.smoothstep(surface-y,0,.4));
      scene.fog=haze;
    } else if (scene.fog === haze) scene.fog=air;
  });
  return <mesh position={[pondCentre.x,reservoir.water-.008,pondCentre.z]} rotation-x={-Math.PI/2}>
    <planeGeometry args={[pond.x1-pond.x0,pond.z1-pond.z0]}/>
    <meshBasicMaterial side={BackSide} color="#88d8c6"/>
  </mesh>;
}

export function PondLab({base}:{base:number}) {
  return <>
    <Underwater base={base}/>
    <Near rect={{x0:-53,x1:-29,z0:180,z1:202}} r={90}>
      <Solid build={lab}/>
      <Meter position={[chemistry,4,187.033]} width={1.28} title={["آزمایش آب","Water tests"]}
        rows={["EC 480 µS/cm · 6 NTU","TDS 310 mg/L · 0.3 ppt","TAN 0.12 mg/L","NO₂-N 0.03 mg/L"]}/>
      <Meter position={[biomass,4,187.033]} width={1.28} title={["رشد ماهی","Growth"]}
        rows={() => [population.length+" × 600 g",population.length*.6+" kg · FCR 1.4","9.6 kg/day",pondAt(pondTime()).feeding ? "● FEED" : "○ IDLE"]}/>
      <Camera at={[tip+.34,1.47,188.7]} yaw={1.02} tilt={-.06}/>
      <Motion at={[tip+.24,deck+.37,188]} run={o=>{o.rotation.y=pondAt(pondTime()).feeding ? pondTime()*21 : 0;}}>
        <Solid build={m=>{m.box(amber,0,.014,0,.48,.032,.045);m.box(amber,0,.014,0,.045,.032,.48);}}/>
      </Motion>
      <Solid build={filter}/>
      <Rotor at={[-49.73,2.39,198.82]} rate={t=>t*8} size={1.38}/>
      <Meter position={[-49.66,3.81,198.33]} width={.92} title={["گردش آب","Recirculation"]} rows={["14 m³/h","1.5 kW"]}/>
      <Stream count={62} color="#b4e8e7" radius={.036} move={(o,i,t)=>{
        const u=(i/62+t*1.95)%1;
        o.position.set(-46+.066*Math.sin(i*8),2.88-.83*u*u,197.7+.065*Math.cos(i*13));
      }}/>
      <Stream count={120} color="#99d5c6" radius={.009} move={(o,i,t)=>{
        o.position.set(-36+Math.sin(i*4.31)*5,1.12+((i*.43+t*.24)%.9),186+Math.cos(i*2.7)*5);
      }}/>
    </Near>
  </>;
}
