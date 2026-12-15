import { gh } from "../greenhouse/climate";
import { Meter } from "../tour/Meter";
import { amber, blue, Camera, ink, ivory, Motion, red, Solid, Station, steel, Stream, teal } from "./model";

export function Trap() {
  return <>
    <Solid build={m=>{
      m.post(.04,1.98,-.21);
      m.box(ink,0,1.93,-.083,.11,.08,.28);
      m.box(amber,0,1.5,0,.49,.5,.023);
      m.box(steel,0,1.79,0,.6,.04,.32);
      for(let i=0;i<16;i++){
        const x=.195*Math.sin(i*7),y=1.51+.189*Math.cos(i*13.7);
        m.ball(ink,x,y,.012,.008,.017,.007,i);
      }
    }}/>
    <Camera at={[0,1.91,.083]} tilt={1.31}/>
    {Array.from({length:5},(_,i)=><Motion key={i} run={(g,t)=>{
      const a=i*3.4+t*(1+i*.12);
      g.position.set(.32*Math.sin(a),1.53+.22*Math.sin(2*a),.16+.1*Math.cos(a*1.7));
      g.rotation.z=.64*Math.cos(a*6);
    }}>
      <Solid build={m=>{
        m.ball(ink,0,0,0,.011,.021,.012);
        for(const s of [-1,1]) m.ball(ivory,.014*s,.01,0,.009,.021,.004,-.78*s);
      }}/>
    </Motion>)}
  </>;
}

export function SamplePlant({ stressed=false }: { stressed?:boolean }) {
  return <Motion run={(g,t)=>{g.rotation.z=Math.sin(t*2)*.018;}}>
    <Solid build={m=>{
      m.rod("#426527",[0,0,0],[.025,1.27,0],.024,.008);
      for(let i=0;i<11;i++){
        const s=i%2?1:-1,y=.26+i*.09;
        const dy=stressed?-.1:.07;
        m.rod("#5a712a",[.01,y,0],[s*.23,y+dy,.03],.007);
        for(let j=1;j<=3;j++) m.ball(stressed?["#b38b22","#a8a32b","#c7bc41"][i%3]:i%3?"#447619":"#719438",s*.075*j,y+dy*j/3,j%2?.045:-.025,.091,.031,.048,dy*6*s);
      }
      for(let i=0;i<8;i++){
        const x=(i%2?.058:-.04)+Math.sin(i)*.041,y=.47+i*.072;
        m.rod("#4e7722",[0,y+.045,0],[x,y,.126],.005);
        m.ball(i<4?red:i<6?"#f1982e":"#99b738",x,y,.147,.068-i*.003);
        m.ball("#477925",x,y+.05,.147,.034,.01,.03);
      }
    }}/>
  </Motion>;
}

function BenchCrop() {
  return <Station name="tomato-scouting" x={-41.8} z={35.98} y={0}>
    <Solid build={m=>{
      for(const x of [0,1.6]) {
        m.box(ivory,x,.89,-.27,.39,.18,.83);
        m.box("#684224",x,.981,-.27,.33,.022,.76);
        m.rod(ink,[x-.1,.95,0],[x-.1,1.12,0],.015);
        m.box(amber,x-.1,1.13,0,.078,.073,.06);
        m.rod(steel,[x-.24,0,-.09],[x-.24,4.96,-.09],.025);
        m.rod(steel,[x+.38,0,0],[x+.38,2.52,0],.027);
        m.box(ink,x+.38,2.32,0,.77,.49,.08);
      }
      for(let i=-1;i<=3;i++){
        const x=1.6*i;
        m.box(ink,x,4.62,-3,.56,.14,6.45);
        for(const a of [-.16,.16]) m.rod(steel,[x+a,4.63,0],[x+a,6.55,0],.009);
      }
    }}/>
    <group position={[-.78,0,.02]}><Trap/></group>
    <group position={[0,.97,0]}><SamplePlant stressed/></group>
    <group position={[1.6,.97,0]}><SamplePlant/></group>
    <Camera at={[2,1.68,.04]} yaw={-1.42}/>
    <Meter position={[.38,2.32,.052]} width={.73} title={["نیاز آبی","Water demand"]} rows={["560 W/m²","VWC 29 %"]}/>
    <Meter position={[1.98,2.32,.052]} width={.73} title={["پیش‌بینی برداشت","Harvest forecast"]} rows={["8 ×  62 mm","0.96 kg  +4 d"]}/>
    <Motion run={(g,t)=>{g.position.y=1.58+.29*Math.sin(t*2);}}>
      <Solid lit build={m=>m.box("#7ee1ff",1.6,0,.236,.53,.009,.009)}/>
    </Motion>
    <Motion run={(g,t)=>{g.visible=t%7<5;}}>
      <Solid lit build={m=>{
        for(let i=-1;i<=3;i++) for(let k=0;k<15;k++) for(const s of [-1,1])
          m.box(k%4?"#ffb3da":"#8caaff",i*1.6+s*.15,4.54,.1-k*.42,.116,.05,.355);
      }}/>
    </Motion>
    <Meter position={[.8,4.27,0]} width={.98} title={["نور مکمل","Grow lights"]} rows={t=>["31.5 / 41.5 klx","LED  "+Number(t%7<5)]}/>
  </Station>;
}

function WaterPlant() {
  return <Station name="irrigation-and-power" x={57} z={59.2} y={0}>
    <Solid build={m=>{
      for(const [x,a] of [[.3,-.48],[2.85,.13]]){
        m.rod(steel,[x,1.19,0],[x,1.62,0],.032);
        m.disc(ink,x,1.62,.02,.203,.094);
        m.disc(ivory,x,1.62,.077,.177,.024);
        for(let j=-5;j<=5;j++){
          const b=j*.45;
          m.box(ink,x+.145*Math.sin(b),1.62+.145*Math.cos(b),.091,.011,.033,.011,-b);
        }
        m.rod(red,[x,1.62,.103],[x+.119*Math.cos(a),1.62-.119*Math.sin(a),.103],.015,.005);
      }
      m.box(ink,1.55,1.87,-.13,1.43,.93,.12);
      m.rod(steel,[1.55,1.22,0],[1.55,1.69,-.132],.032);
      m.ball("#54acc5",1.15,.126,.47,.45,.013,.26);
      m.box(ink,-1.23,1.3,-.59,1.38,2.32,.38);
      m.box(ivory,-1.23,1.27,-.378,1.28,2.1,.07);
      for(let j=0;j<4;j++) {
        const x=-1.67+j*.29;
        m.box(steel,x,1.245,-.287,.222,.32,.12);
        m.box(j===1?red:teal,x,1.25,-.2,.17,.138,.08);
        m.box(ink,x,.74,-.32,.225,.32,.18);
        m.rod(amber,[x,.73,-.235],[x,1.12,-.235],.012);
      }
    }}/>
    <group position={[0,0,.98]}>
    <Solid build={m=>{
      m.box(ink,-4.06,1.29,.17,1.29,.85,.08);
      m.post(-4.06,1.5,.1);
      for(const s of [-1,1]){
        const x=-4.06+s*.349;
        m.rod(steel,[x,.12,.43],[x,.44,.43],.256);
        m.rod(s<0?teal:blue,[x,.441,.43],[x,.455,.43],.226);
        for(const a of [-.11,.11]){
          m.rod(ivory,[x+a,.43,.42],[x+a,.7,.42],.031);
          m.rod(ink,[x+a,.697,.42],[x+a,.94,.18],.008);
        }
        m.rod(blue,[x,.75,.22],[x,.75,.38],.032);
      }
    }}/>
    <Meter position={[-4.06,1.29,.218]} width={1.22} title={["ورودی و زه‌آب","Feed → Drain"]} rows={["EC 2.0 → 2.4 mS/cm","pH 5.9  20 %"]}/>
    <Stream count={26} radius={.017} color="#77ddff" move={(o,i,t)=>{o.position.set(-4.06+(i%2?.349:-.349),.745-.28*((i/13+t*3)%1),.408);}}/>
    </group>
    <Meter position={[1.55,1.87,-.06]} width={1.36} title={["فیلتر","Filter · ΔP"]} rows={["3.12 → 2.50","0.62 bar !"]}/>
    <Stream count={35} radius={.023} color="#6ee3f7" move={(o,i,t)=>{
      const a=(t*2+i/35)%1;
      o.position.set(1.15+.09*Math.sin(i)*a,1.21-a*a*1.07,.06+a*.42);
      o.scale.setScalar(t%7<5?1:0);
    }}/>
    <Meter position={[-1.23,1.87,-.325]} width={1.09} title={["برق و بازخورد","Power · Feedback"]} rows={t=>["39 W  81 %","12.6 V","R1 1  →  M1 "+Number(t%6>4)]}/>
    <Motion run={(g,t)=>{g.visible=t%6<=4 && t%1<.73;}}><Solid lit build={m=>m.disc("#ff3000",-1.38,1.25,-.143,.09,.04)}/></Motion>
    <Meter position={[-7.6,2.46,-.59]} width={1.34} title={["نوبت آبیاری","Zone schedule"]} rows={()=>gh.zone<0 ? ["IDLE","0.0 m³/h"] : ["Z "+(gh.zone+1)+"   180 s","12.4 m³/h"]}/>
  </Station>;
}

export function Crop() {
  return <><WaterPlant/><BenchCrop/></>;
}
