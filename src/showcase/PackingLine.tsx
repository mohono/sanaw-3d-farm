import { useMemo } from "react";
import * as THREE from "three";
import { Meter } from "../tour/Meter";
import { gh } from "../greenhouse/climate";
import { amber, blue, Camera, ink, ivory, Motion, red, Rotor, Solid, steel, Stream, teal } from "./model";
import { lot } from "./lot";

function Code() {
  const map=useMemo(()=>{
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=lot.length+8;
    const g=canvas.getContext("2d")!;
    g.fillStyle="#fff";
    g.fillRect(0,0,canvas.width,canvas.height);
    g.fillStyle="#000";
    lot.forEach((row,y)=>[...row].forEach((value,x)=>{if(value==="1")g.fillRect(x+4,y+4,1,1);}));
    const tex=new THREE.CanvasTexture(canvas);
    tex.magFilter=THREE.NearestFilter;
    return tex;
  },[]);
  return <mesh><planeGeometry args={[.241,.241]}/><meshBasicMaterial map={map} toneMapped={false}/></mesh>;
}

function LabelStation() {
  return <group position={[-36,0,-43.85]}>
    <Solid build={m=>{
      m.box(ink,-.22,.96,.08,.91,.102,.626);
      m.box(steel,-.22,1.024,.08,.842,.037,.58);
      m.box("#bd8347",-.22,1.198,.08,.675,.312,.493);
      m.box("#edcc9d",-.22,1.359,.08,.11,.015,.498);
      m.box(ink,.55,1.136,0,.423,.462,.464);
      m.box(ivory,.55,1.273,.071,.434,.196,.386);
      m.box(teal,.55,1.264,.272,.357,.034,.032);
      m.disc(steel,.55,1.423,-.1,.128,.18);
      m.disc(ivory,.55,1.423,.002,.117,.037);
      m.rod(ink,[.124,.923,-.219],[.124,1.86,-.219],.025);
      m.box(ink,.124,1.775,-.207,.89,.599,.06);
      m.box(ink,.208,1.222,.356,.41,.324,.049);
    }}/>
    <group position={[-.23,1.197,.329]}><Code/></group>
    <Motion run={(g,t)=>{g.position.set(.535,1.256-(t%3)*.035,.291); g.scale.y=.25+t%3*.25;}}>
      <Solid build={m=>{m.box(ivory,0,0,0,.232,.194,.006);for(let i=0;i<11;i++)m.box(ink,-.09+i*.017,0,.005,.006,.117,.004);}}/>
    </Motion>
    <Motion run={(g,t)=>{g.position.set(-.23,1.197+.1*Math.sin(t*2.7),.337); g.visible=t%6<3;}}>
      <Solid lit build={m=>m.box("#f73e49",0,0,0,.254,.005,.002)}/>
    </Motion>
    <Meter position={[.124,1.775,-.17]} width={.84} title={["ترازو و چاپگر","Scale · Print"]} rows={["2.00 kg  A17","QC  A"]}/>
    <Meter position={[.208,1.222,.384]} width={.391} title={["سابقهٔ سری","Lot history"]} rows={t=>t%6<3?["QR  A17","GH-A  →  QC A"]:["A17  ✓","4.6 °C"]}/>
  </group>;
}

export function PackingLine() {
  return <>
    <group position={[-33.5,0,-50.8]}>
      <Solid build={m=>{
        for(const x of [-1.4,1.4,3.55,7.83]) for(const z of [-.632,.632])
          m.box(x>3?steel:blue,x,1.482,z,.111,1.321,.1);
        for(let i=0;i<6;i++) {
          const x=3.97+i*.63;
          m.rod(blue,[x,1.958,-.52],[x,1.958,.52],.031);
          m.rod(ink,[x,1.968,0],[x,1.846,0],.024,.078);
        }
        m.box(teal,2.52,2.07,0,1.8,.29,1.39);
        for(const x of [2.12,2.92]){
          m.disc(ink,x,1.827,.22,.303,.132);
          m.box(steel,x,1.457,0,.561,.097,.87);
        }
        m.rod(ink,[.89,1.854,.097],[.89,2.12,.097],.041);
        m.box(ink,0,2.161,.68,1.094,.682,.068);
        m.box(ink,4.76,2.191,.687,1.337,.735,.078);
      }}/>
      <Camera at={[.89,1.802,.097]} tilt={1.05} yaw={-.77}/>
      {[2.12,2.92].map(x=><Rotor key={x} at={[x,1.827,.302]} size={1.44} rate={t=>t*15}/>)}
      <Stream count={138} color="#7bddff" radius={.018} move={(o,i,t)=>{
        const a=(t*2.1+i/138)%1;
        o.position.set(3.97+(i%6)*.63+.151*Math.cos(i)*a,1.844-a*.729,.381*a*Math.sin(i));
      }}/>
      <Motion run={(g,t)=>{g.position.x=.56*Math.sin(t*3);}}>
        <Solid lit build={m=>m.box("#66efec",0,1.315,0,.018,.02,.813)}/>
      </Motion>
      <Meter position={[0,2.161,.722]} width={1.026} title={["درجه‌بندی","Optical grade"]} rows={()=>["A  62 mm","N  "+Math.floor(gh.belt*8/2.47)]}/>
      <Meter position={[4.76,2.191,.736]} width={1.14} title={["شست‌وشو و خشک‌کن","Wash · Dry"]} rows={["1,200 kg/h","M1 → M2"]}/>
    </group>
    <LabelStation/>
    <Meter position={[-21.45,1.4,-42.646]} width={1.42} title={["اولویت خروج","First expiry"]} rows={["A17   2 d","A18   5 d"]}/>
    <Solid build={m=>{
      m.box(ink,-21.45,1.4,-42.717,1.51,.94,.102);
      m.table(-19.89,1.273,-47,5.75,1.29);
      for(let i=0;i<22;i++)m.rod(steel,[-22.601+i*.257,1.273,-47.6],[-22.601+i*.257,1.273,-46.4],.083);
    }}/>
    {[0,1,2].map(i=><Motion key={i} run={(g,t)=>{
      const p=((t%18<7?t%18:7)+i*2)%6;
      g.position.set(-22.45+p,1.617,-47);
    }}>
      <Solid build={m=>{
        m.box("#bb814a",0,0,0,.806,.513,.87);
        m.box("#f4cf90",0,0,0,.132,.529,.882);
        m.box(ivory,-.153,0,.439,.28,.189,.01);
      }}/>
    </Motion>)}
  </>;
}

const offset=(t:number)=>16*Math.sin(Math.PI*THREE.MathUtils.clamp((t%18-8)/10,0,1))**2;

/** The loading conveyor stops, the roll-up shutter drops, and the reefer pulls forward. */
export function Reefer() {
  return <Motion at={[-16.95,0,-47]} run={(g,t)=>{g.position.x=-16.95+offset(t);}}>
    <Solid build={m=>{
      m.box(ink,5.9,1,0,11.98,.39,1.78);
      for(const y of [1.25,3.7])m.box(ivory,4.7,y,0,9.4,.15,2.5);
      m.box(ivory,9.31,2.47,0,.178,2.43,2.38);
      m.box(teal,10.8,2.016,0,2.4,2.2,2.39);
      m.box("#29414d",12,2.5,0,.042,.973,2.199);
      m.box(steel,12,.955,0,.138,.311,2.41);
      m.box(ink,12.021,1.62,0,.093,.679,1.426);
      for(let i=0;i<5;i++)m.box(steel,12.081,1.36+i*.125,0,.031,.047,1.34);
      for(const s of [-1,1]){
        m.box(ivory,4.7,2.47,s*1.193,9.4,2.44,.115);
        m.box(teal,4.7,1.665,s*1.26,9.4,.335,.027);
        m.box("#29414d",10.956,2.5,s*1.197,1.72,.89,.038);
        m.box(amber,12.022,1.337,s*.897,.049,.223,.319);
        m.box(ink,11.775,2.45,s*1.39,.159,.581,.213);
        m.box(steel,11.775,2.181,s*1.26,.105,.093,.302);
        m.box(red,.173,1.05,s*.931,.266,.281,.076);
        for(let i=0;i<8;i++)m.box(ivory,i+1,1.58,s*1.277,.296,.092,.017);
      }
      m.box(ink,4.748,2.634,1.283,2.53,1.609,.056);
      m.box(steel,8.392,2.809,1.311,1.465,1.185,.147);
      for(const x of [8.072,8.709])m.disc(ink,x,2.823,1.399,.287,.045);
      for(let i=0;i<5;i++)for(let j=0;j<3;j++)
        m.box("#b88755",3.352+i*1.14,1.654+j*.674,0,1.08,.643,1.99);
    }}/>
    <Motion run={(g,t)=>{
      const open=1-THREE.MathUtils.smoothstep(t%18,7,8)+THREE.MathUtils.smoothstep(t%18,17,18);
      g.scale.y=1-open*.959;
      g.position.y=3.639;
    }}>
      <Solid build={m=>{
        m.box(steel,.066,-1.167,0,.136,2.33,2.362);
        for(let i=0;i<12;i++)m.box(ink,-.012,-.099-i*.189,0,.019,.016,2.337);
      }}/>
    </Motion>
    <Meter position={[4.748,2.634,1.32]} width={2.391} title={["زنجیرهٔ سرد","Cold chain"]} rows={["A17  4.6 °C","30 km · 30 min"]}/>
    {[8.072,8.709].map(x=><Rotor key={x} at={[x,2.823,1.449]} size={1.31} rate={t=>t*12}/>)}
    {[2.2,3.5,11.05].map(x=><Motion key={x} at={[x,.55,0]} run={(g,t)=>{g.rotation.z=-offset(t)/.52;}}>
      <Solid build={m=>{
        for(const s of [-1,1]){
          m.disc("#202424",0,0,s*1.031,.52,.362);
          m.disc(steel,0,0,s*1.218,.324,.053);
          m.disc(ink,0,0,s*1.25,.134,.046);
          for(let j=0;j<8;j++)m.disc(ink,.232*Math.cos(j*.7854),.232*Math.sin(j*.7854),s*1.249,.042,.012);
        }
      }}/>
    </Motion>)}
  </Motion>;
}
