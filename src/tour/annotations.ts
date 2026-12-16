import {drawNetwork} from "./network";
import {demonstration} from "../story/now";
import { Vector3, type PerspectiveCamera } from "three";
import { cowAt, herd } from "../animal/motion";
import { passWidth, passX0, passZ0, passZ1 } from "../farm/layout";
import { farm } from "../farm/state";
import { makeLeaders, population, steer, swim } from "../farm/fishSim";
import { pondTime } from "../farm/pondClock";
import { pondPhase } from "../farm/pondSim";
import { farmClock } from "../kit/clock";
import { groundAt } from "../land/terrain";
import { local, RTL } from "../story/lang";
import type { Shot } from "./shot";
import { fishLengthCm, plotIndex, plotYield, speedLabel } from "./instruments";

const leaders = makeLeaders();
const point = new Vector3();
const pasture = herd.filter(c => c.area === "pasture");
const sea = "#5affcb", sun = "#ffca52";
type Coord = [number, number, number];

/** Project the farm's own coordinates, even as the lens or moving subject changes. */
export function annotate(canvas:HTMLCanvasElement, camera:PerspectiveCamera, layer:Shot["overlay"]) {
  if(layer==="network")return drawNetwork(canvas,camera,demonstration.networkTime??0);
  const g = canvas.getContext("2d")!;
  if (!g) return;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const k = Math.min(2,window.devicePixelRatio);
  if (canvas.width !== Math.round(w*k) || canvas.height !== Math.round(h*k)) {
    canvas.width = Math.round(w*k); canvas.height = Math.round(h*k);
  }
  g.setTransform(k,0,0,k,0,0);
  g.clearRect(0,0,w,h);
  const project = ([x,y,z]:Coord) => {
    const p = point.set(x,y,z).project(camera);
    return {x:(1+p.x)*w/2,y:(1-p.y)*h/2,visible:Math.abs(p.z)<1};
  };
  function path(vertices:Coord[],color:string,fill=false) {
    const points=vertices.map(project);
    if (!points.every(p=>p.visible)) return;
    g.beginPath();
    points.forEach(p=>g.lineTo(p.x,p.y));
    if (fill) {g.closePath();g.fillStyle=color+"42";g.fill();}
    g.lineWidth=1.8;g.strokeStyle=color;g.stroke();
  }
  function dot(pos:Coord,r:number,color:string) {
    const p=project(pos);
    if (!p.visible) return;
    g.beginPath();g.arc(p.x,p.y,r,0,2*Math.PI);
    g.strokeStyle="#052621";g.fillStyle=color;g.fill();g.stroke();
  }
  function label(x:number,y:number,text:string) {
    g.font="600 13px Vazirmatn, sans-serif";
    const width=g.measureText(text).width+18;
    if (x<width/2 || x>w-width/2 || y<16 || y>h-65) return;
    g.fillStyle="#072f2bf2";g.beginPath();g.roundRect(x-width/2,y-13,width,26,6);g.fill();
    g.fillStyle="white";g.textAlign="center";g.fillText(text,x,y+5);
  }
  function rect(x:number,z:number,dx:number,dz:number,color:string,text="",height=3.5) {
    const y=groundAt(x+dx/2,z+dz/2)+height;
    path([[x,y,z],[x+dx,y,z],[x+dx,y,z+dz],[x,y,z+dz]],color,true);
    const p=project([x+dx/2,y,z+dz/2]);
    if (text && p.visible) label(p.x,p.y,local(text));
  }
  if (layer==="zones" || layer==="health") {
    const health=layer==="health";
    const values=health?plotIndex:plotYield;
    for(const [i,c] of [sea,sun,"#7ed1ff",sea].entries()){
      const x=-256+80*(i%2),z=i<2?-182:-49;
      rect(x,z,76,129,c,health?"NDVI  "+values[i]:values[i]+" t/ha");
    }
  } else if (layer==="herd") {
    for(const cow of pasture) {
      const {x,z}=cowAt(cow,farmClock.t);
      dot([x,groundAt(x,z)+1.8,z],2.7,sea);
    }
  } else if (layer==="passes" && farm.combine) {
    const {x,z} = farm.combine;
    const pass=Math.max(0,Math.min(15,Math.floor((x-passX0)/passWidth)));
    const a=passX0+pass*passWidth;
    const lo=Math.max(passZ0,z-26), hi=Math.min(passZ1,z+26);
    rect(a,lo,passWidth,hi-lo,sea,"",1.3);
    rect(a+(pass===0?1:-1)*passWidth,lo,passWidth,hi-lo,sun,"",1.3);
    dot([x,groundAt(x,z)+4,z],5,sea);
    label(w/2,50,local(speedLabel(farm.combine.v)+"   ·   "+passWidth.toFixed(2)+" m"));
  } else if (layer==="route") {
    const routes:Coord[][]=[[[-17,2,71],[15,2,71],[15,2,90],[95,2,90],[95,2,319]]];
    for (const route of routes) {
      for(let i=1;i<route.length;i++) {
        const a=route[i-1],b=route[i];
        path([a,b],sea);
        const t=(farmClock.t*.36)%1;
        dot([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t],4,sun);
      }
    }
  } else if(layer==="fish") {
    const time=pondTime(), phase=pondPhase(time);
    steer(leaders,time);
    let score=Infinity,best:{x:number;y:number;size:number;radius:number}|undefined;
    for (const fish of population) {
      if(!fish.bite) continue;
      swim(point,fish,leaders,time,phase);
      point.y+=.16; // Height of the pond group above the terrain datum.
      const depth=-point.applyMatrix4(camera.matrixWorldInverse).z;
      if (depth<1.2 || depth>9) continue;
      const radius=.46*fish.size*h*camera.projectionMatrix.elements[5]/(2*depth);
      point.applyMatrix4(camera.projectionMatrix);
      const x=(1+point.x)*w/2,y=(1-point.y)*h/2;
      if(x<radius || x>w-radius || y<radius*.4+52 || y>h-radius*.4-62) continue;
      const d=Math.hypot(x-w/2,y-h/2)+depth*6;
      if (d<score) {best={x,y,radius,size:fish.size};score=d;}
    }
    if (best) {
      const {x,y,size,radius:r}=best;
      g.strokeStyle=sea;g.lineWidth=1.5;g.strokeRect(x-r,y-r*.4,2*r,.8*r);
      label(x,y-r*.4-18,local((RTL?"طول تقریبی ":"Length ≈ ")+fishLengthCm(size)+" cm"));
    }
  }
}
