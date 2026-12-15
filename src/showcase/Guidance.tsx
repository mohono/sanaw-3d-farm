import { Meter } from "../tour/Meter";
import { farm } from "../farm/state";
import { amber, ink, ivory, Solid, steel } from "./model";

export function Guidance({ combine=false }: { combine?:boolean }) {
  const x=combine?.6:0, y=combine?3.9:3.06;
  return <group name="gnss-instruments">
    <Solid build={m=>{
      m.rod(ink,[x,y,0],[x,y+.067,0],.243);
      m.rod(amber,[x,y+.064,0],[x,y+.158,0],.226,.202);
      m.ball(ivory,x,y+.151,0,.203,.081,.203);
      m.rod(steel,[x,y,.54],[x,y+.48,.54],.017);
      m.rod(ink,[x,y+.36,.54],[x,y+.52,.54],.024);
      m.rod(ink,[x,y+.03,.147],[x,y+.03,.54],.016);
      if(combine){
        m.box(ink,1.52,2.77,1.017,.691,.458,.062);
        m.rod(steel,[1.52,2.57,1.017],[1.52,2.32,1.017],.023);
      }
    }}/>
    {combine && <Meter position={[1.52,2.77,1.054]} width={.64} title={["هدایت ماهواره‌ای","GNSS"]} rows={()=>["Δ  8 cm",((farm.combine?.v??0)*3.6).toFixed(1)+" km/h"]}/>}
  </group>;
}
