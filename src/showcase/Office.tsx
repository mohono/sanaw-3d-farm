import { useMemo } from "react";
import { mapTexture } from "../estate/mapBoard";
import { Meter } from "../tour/Meter";
import { amber, blue, Camera, ink, ivory, Motion, red, Rotor, Solid, Staff, Station, steel, teal } from "./model";

const relay = (t:number) => t%8>=3;

function Bench() {
  return <group position={[2,1.08,0]}>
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
    <Meter position={[-.825,.93,0]} width={.81} title={["حسگر و رله","DHT22 · Relay"]} rows={t=>[relay(t)?"28.3 °C  58 %":"26.5 °C  59 %", relay(t)?"R1 → FAN  1":"R1 → FAN  0"]}/>
    <Meter position={[0,.93,0]} width={.79} title={["پاور و باتری","Power · Battery"]} rows={["39 W  12.6 V","81 %"]}/>
    <Meter position={[.825,.93,0]} width={.81} title={["ارتباط","Gateway · GSM"]} rows={t=>["LoRa → GW","SIM  "+Math.floor(t%99)+" TX"]}/>
    <Meter position={[.445,.114,.34]} width={.8} title={["دوقلوی دیجیتال","Digital twin"]} rows={t=>["DHT22 → R1  "+Number(relay(t)),"OTA  "+Math.min(100,Math.floor(t%9*13))+" %"]}/>
  </group>;
}

export function Office() {
  const map=useMemo(mapTexture,[]);
  return <Station name="hq-operations" x={136} z={165}>
    <Solid build={m=>{
      m.box("#a4a9a4",0,.05,.79,7.8,.24,3.55);
      m.box(teal,0,3.39,.79,7.87,.17,3.56);
      m.box(ivory,0,3.28,.79,7.81,.06,3.5);
      m.box(ink,0,1.67,-.59,7.49,3,.12);
      for(const s of [-1,1]) {
        m.box(teal,s*3.76,1.73,2.31,.13,3.2,.13);
        m.box(steel,s*3.76,1.73,.14,.12,3.2,1.61);
      }
      m.table(0,1.08,0,7.4,1.05);
      for(const x of [-2.73,-1.47,-.21,1.175,2,2.825]) {
        m.box(ink,x,1.535,-.093,.072,.93,.1);
        m.box(ink,x,2,-.057,1.25*(x<0?1:.66),x<0?.803:.545,.087);
      }
      for(const x of [-2.7,-1.4,-.17]) {
        m.box(ink,x,1.1,.234,.65,.04,.235);
        for(let i=0;i<13;i++) for(let j=0;j<4;j++) m.box(steel,x-.28+i*.047,1.126,.153+j*.054,.039,.013,.043);
        m.ball(ink,x+.44,1.11,.22,.059,.046,.09);
      }
      // Rack, patch leads and network ports.
      m.box(ink,.46,1.09,-.058,.44,1.86,.46);
      for(let i=0;i<11;i++) {
        m.box(steel,.46,.34+i*.15,.18,.39,.117,.024);
        for(let j=0;j<5;j++) m.box(teal,.333+j*.062,.34+i*.15,.205,.043,.045,.04);
      }
      m.rod(ink,[-3.72,3.27,2.31],[-3.72,2.93,2.55],.039);
    }}/>
    <Camera at={[-3.72,2.9,2.56]} yaw={-.55}/>
    <Staff at={[-3.38,.17,.96]} role="manager" yaw={1.04}/>
    <mesh position={[-2.73,2,.002]}><planeGeometry args={[1.18,.754]}/><meshBasicMaterial map={map} toneMapped={false}/></mesh>
    <Meter position={[-2.73,1.36,-.012]} width={.71} title={["امنیت","Security"]} rows={["CAM 01 · 02","ACL  ✓"]}/>
    <Meter position={[-1.47,2,.002]} width={1.18} title={["قاعدهٔ تهویه","Ventilation rule"]} rows={t=>[relay(t)?"28.3 °C > 28":"26.5 °C < 28",relay(t)?"FAN 1 → SMS":"FAN 0","RH  58 %"]}/>
    <Meter position={[-.21,2,.002]} width={1.18} title={["مدل دستگاه","Device model"]} rows={["DHT22 · T  °C","RH  %  → R1","SET  0 / 1"]}/>
    <Meter position={[-.92,1.375,.03]} width={.79} title={["گزارش شیفت","Shift log"]} rows={t=>["R1  "+Math.floor(t/8)+" ×",relay(t)?"SMS  ✓":"R1  0"]}/>
    <Bench/>
  </Station>;
}
