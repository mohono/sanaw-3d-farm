import { Meter } from "../tour/Meter";
import { SamplePlant, Trap } from "./Crop";
import { amber, blue, ink, ivory, Motion, red, Solid, Staff, Station, steel, Stream, teal } from "./model";

function RootZone() {
  return <Station name="orchard-root-profile" x={-158.75} z={26.7}>
    <Solid build={m=>{
      m.box(ink,0,.108,0,2.1,.2,.77);
      for(let j=0;j<3;j++){
        const y=1.067-j*.3;
        m.box(["#71452c","#93603a","#b78256"][j],0,y,0,2,.3,.62);
        for(let i=0;i<38;i++) m.ball(["#9d7544","#512e18"][i%2],.97*Math.sin(i*12+j),y+.134*Math.cos(8*i),.31,.016,.009,.006);
        const x=-.82+j*.69;
        m.rod(steel,[x,y-.087,.341],[x,1.37,.341],.025);
        m.rod(ivory,[x,y-.152,.341],[x,y-.069,.341],.04);
        m.box([red,amber,teal][j],x,1.39,.341,.158,.14,.132);
        m.rod(ink,[x,1.48,.341],[.92,1.55,-.075],.009);
      }
      m.box("#51321a",0,.264,0,2,.113,.62);
      m.rod("#996a3f",[-.5,1.19,.25],[-.486,1.88,.18],.057,.029);
      for(let i=0;i<15;i++){
        const x=-.43+.46*Math.cos(i),y=.61+.34*Math.sin(i*13.4);
        m.rod("#f4cd8a",[-.5,1.204,.314],[x,y,.319],.012,.006);
        m.rod("#f4cd8a",[x,y,.319],[x+.106*Math.sin(i),y-.13,.318],.006,.002);
      }
      m.post(.91,2.31,-.1);
      m.box(ink,.55,2.05,.129,1.09,.75,.128);
      m.rod(ink,[-1.02,1.36,-.13],[1.02,1.36,-.13],.023);
    }}/>
    <group position={[-.51,1.55,.18]} scale={.78}><SamplePlant/></group>
    <Meter position={[.55,2.05,.2]} width={1.04} title={["مکش خاک","Soil tension"]} rows={["30 cm   24 kPa","60 cm   31 kPa","90 cm   36 kPa"]}/>
    <Stream count={15} radius={.018} color="#7ddcfa" move={(o,i,t)=>{o.position.set((i%3-1)*.52,1.36-((i/15+t*2)%1)*.14,-.132);}}/>
  </Station>;
}

function Drone() {
  return <Station name="orchard-survey" x={-165} z={24} y={9} r={190}>
    <Motion run={(g,t)=>{
      g.position.set(Math.sin(t*.58)*1.8,.22*Math.sin(2*t),.77*Math.cos(.58*t));
      g.rotation.set(.087,.3*Math.sin(t),-.086*Math.cos(.58*t));
    }}>
      <Solid build={m=>{
        m.ball(ivory,0,0,0,.35,.15,.41);
        m.box(teal,0,.13,0,.305,.078,.42);
        m.disc(ink,0,-.196,0,.139,.28);
        m.disc(blue,0,-.204,.142,.094,.024);
        for(const x of [-.61,.61]){
          for(const z of [-.61,.61]){
            m.rod(ink,[0,0,0],[x,.055,z],.081,.04);
            m.rod(steel,[x,.025,z],[x,.196,z],.082);
            m.ball(x<0?red:teal,x,.04,z,.081,.05,.083);
            m.rod(ivory,[x*.31,0,z*.2],[x*.45,-.417,z*.33],.025);
          }
          m.rod(ink,[x*.45,-.416,-.327],[x*.45,-.416,.327],.026);
        }
      }}/>
      {[-.61,.61].flatMap(x=>[-.61,.61].map(z=><Motion key={x+","+z} at={[x,.196,z]} run={(g,t)=>{g.rotation.y=t*40*Math.sign(x*z);}}>
        <Solid build={m=>{m.ball(ink,0,0,0,.415,.013,.043); m.ball(amber,0,.014,0,.046,.023,.046);}}/>
      </Motion>))}
    </Motion>
  </Station>;
}

function Pests() {
  return <Station name="orchard-scouting" x={-152.8} z={26.58}>
    <Trap/>
    <Solid build={m=>{
      m.post(.78,1.96,-.14);
      m.box(ink,.78,1.61,-.064,.91,.62,.109);
      m.box("#74513b",0,.244,.33,1.98,.49,.966);
      m.box("#52382b",0,.499,.33,1.93,.035,.914);
      for(let i=0;i<9;i++){
        const x=.9*Math.sin(i*7.68),z=.26+.26*Math.cos(i*3.1),y=.27+.14*Math.sin(i);
        m.rod("#668319",[x,.51,z],[x,y+.51,z],.011);
        for(let j=0;j<7;j++){
          const s=j%2?1:-1;
          m.ball(j%3?"#8cad2b":"#547422",x+s*.065,.51+y*j/8,z+j*.005,.109,.024,.044,.54*s);
        }
        m.ball("#9e5e29",x,y+.51,z,.026);
        for(let k=0;k<8;k++)m.ball("#f6c91e",x+.031*Math.sin(k*.785),y+.51+.031*Math.cos(k*.785),z,.018);
      }
    }}/>
    <Meter position={[.78,1.61,0]} width={.87} title={["تله و علف هرز","Trap & weeds"]} rows={["7 d  3 → 16","9 / m²"]}/>
  </Station>;
}

function FruitSample() {
  return <Station name="apple-ripeness" x={-155.35} z={26.62}>
    <Solid build={m=>{
      m.table(0,1.07,0,1.79,.758);
      m.rod(ink,[0,1,-.228],[0,1.98,-.228],.027);
      m.box(ink,0,1.77,-.195,1.09,.698,.077);
      // Three numbered sample groups from the row, from green through blush to ripe.
      for(let c=0;c<3;c++){
        const x=(c-1)*.551;
        m.box(teal,x,1.1,.063,.527,.072,.556);
        for(let i=0;i<9;i++){
          const px=x+(i%3-1)*.157,pz=.063+(Math.floor(i/3)-1)*.161;
          const radius=.066+.005*Math.sin(i*9+c);
          const color=["#a3bc42","#e29836","#be321b"][c];
          m.ball(color,px,1.196,pz,radius,.067,radius);
          m.ball(c===0?"#81ae23":c===1?"#c55d24":"#e5451f",px+.017,1.202,pz,radius*.814,.061,radius*.96);
          m.rod("#583a23",[px,1.249,pz],[px+.009,1.291,pz],.005);
          if(i%3===0)m.ball("#327426",px-.03,1.272,pz,.042,.009,.014,-.3);
        }
      }
    }}/>
    <Meter position={[0,1.77,-.15]} width={1.04} title={["نمونهٔ رسیدگی","Ripeness sample"]} rows={["27 ×  74 mm","A → B → C"]}/>
  </Station>;
}

function Rates() {
  // A calibration rack under the open implement shed. Catch trays isolate each circuit.
  return <Station name="application-calibration" x={279} z={-172}>
    <Solid build={m=>{
      m.table(0,.35,0,4,.93);
      m.box(ink,0,1.25,-.32,3.8,.15,.19);
      for(const x of [-1.89,1.89]) m.box(steel,x,1,-.32,.08,1.52,.083);
      for(const x of [-1.23,0,1.23]){
        m.box(teal,x,.42,0,1.12,.14,.83);
        m.box("#725138",x,.5,0,1.06,.029,.78);
        m.rod(steel,[x,1.19,0],[x,1.82,0],.139,.45);
        m.rod(x<0?amber:x===0?teal:blue,[x,1.72,0],[x,1.9,0],.46);
        m.rod(ink,[x,1.03,0],[x,1.19,0],.075);
        m.box(ink,x,2.21,0,1.01,.649,.108);
      }
    }}/>
    {[-1.23,0,1.23].map((x,i)=><group key={i} position={[x,0,0]}>
      <Meter position={[0,2.21,.06]} width={.96} title={i===0?["بذر","Seed"]:i===1?["کود","Fertilizer"]:["پاشش","Spray"]} rows={t=>[t%8<4?"A → B":"B → A", (t%8<4?[160,84,135]:[125,50,80])[i]+(i===2?" L/ha":" kg/ha")]}/>
      <Stream count={51} radius={i===2?.013:.019} color={[amber,ivory,"#64d6ff"][i]} move={(o,j,t)=>{
        const h=((t*2.7+j/51)%1)**2;
        o.position.set(h*Math.sin(j*21)*(i===2?.4:.27),1.04-.515*h,.2*h*Math.cos(j));
        o.scale.setScalar(t%8<4||j%3?1:0);
      }}/>
    </group>)}
  </Station>;
}

function Service() {
  return <Station name="workshop-diagnostics" x={241} z={-176.5}>
    <Solid build={m=>{
      m.table(0,1.04,0,3.03,1);
      m.box(teal,0,.541,0,2.5,.857,.87);
      for(let i=0;i<5;i++){
        m.box(ink,0,.218+.152*i,.45,2.37,.124,.05);
        m.box(steel,0,.244+.152*i,.489,1.9,.021,.036);
      }
      m.box(ink,-.67,1.63,-.16,1.54,1.14,.161);
      m.box(steel,.74,1.234,0,1.14,.361,.64);
      for(let i=0;i<4;i++){
        const x=.35+.26*i;
        m.rod(ink,[x,1.37,0],[x,1.8,0],.109);
        m.rod(amber,[x,1.77,0],[x,1.83,0],.118);
        m.rod(red,[x,1.83,0],[0,2,-.18],.013);
      }
      m.disc(ink,.72,1.36,.349,.27,.11);
      m.disc(steel,.72,1.36,.41,.162,.04);
    }}/>
    <Motion at={[.72,1.36,.44]} run={(g,t)=>{g.rotation.z=-t*4;}}><Solid build={m=>m.box(amber,0,0,0,.29,.031,.016)}/></Motion>
    <Meter position={[-.67,1.63,-.064]} width={1.436} title={["سرویس موتور","Engine service"]} rows={["498 / 500 h","1800 rpm  75 kW","48 L / 6 ha"]}/>
    <Staff at={[1.61,.09,.62]} yaw={2.56} role="mechanic"/>
  </Station>;
}

export function Field() {
  return <>
    <RootZone/><FruitSample/><Drone/><Pests/><Rates/><Service/>
    <Station name="rain-log" x={190.3} z={175}>
      <Solid build={m=>{m.post(0,1.53,0); m.box(ink,0,1.23,.035,1.18,.74,.094); m.rod(ink,[0,.64,0],[-.79,.64,0],.01);}}/>
      <Meter position={[0,1.23,.09]} width={1.13} title={["هواشناسی","Weather"]} rows={["24.1 °C  41 %","4.9 m/s  290°","0.0 mm"]}/>
    </Station>
    <Station name="orchard-volume" x={-103} z={109}>
      <Solid build={m=>{m.post(0,1.52,0);m.box(ink,0,1.26,.05,1.12,.72,.125);m.rod(blue,[0,.4,0],[1.5,.4,-1.45],.055);}}/>
      <Meter position={[0,1.26,.12]} width={1.08} title={["حجم آبیاری","Zone volume"]} rows={t=>["534.0 m³",(534+Math.min(3,t%15*.3)).toFixed(1)+" m³"]}/>
    </Station>
    <Station name="grain-testing" x={165} z={-172}>
      <Solid build={m=>{
        m.table(0,.89,0,2.76,.94);
        m.box(ink,-.55,1.38,0,1.43,.93,.095);
        m.rod(teal,[.77,.89,0],[.77,1.34,0],.398);
        m.rod(steel,[.77,1.33,0],[.77,1.375,0],.415);
        m.rod(amber,[.77,1.375,0],[.77,1.39,0],.365);
        for(let i=0;i<120;i++) {
          const r=.34*Math.sqrt(i/120);
          m.ball("#d5a248",.77+r*Math.sin(2.4*i),1.39,.001+r*Math.cos(i*2.4),.024,.016,.042,i);
        }
        m.rod(ivory,[.77,1.39,0],[.77,1.88,0],.034);
        m.rod(ink,[.77,1.88,0],[0,1.72,0],.017);
      }}/>
      <Meter position={[-.55,1.38,.06]} width={1.386} title={["هوای سیلو و دانه","Air · Grain"]} rows={["27.5 °C  64 % RH","H₂O  13.2 %"]}/>
    </Station>
  </>;
}
