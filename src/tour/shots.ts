import { introScenes } from "./intro";
import type { Shot } from "./shot";
import { animalShots } from "./animalShots";
import { siteShots } from "./siteShots";

const dive = [-32,4.7,191,-31,1.8,186,58];
export const shots: Record<string,Shot[]> = {
  ...siteShots, ...animalShots,
  pond: [
    {topic:1,fa:"ایستگاه کیفیت آب",en:"Pier instruments",pose:[-42.38,3.8,184.65,-42.8,2.54,186.32,45]},
    {topic:2,fa:"آزمون آب و شوری",en:"Water tests",pose:[-44.85,4.7,189.15,-45.05,3.5,187,48]},
    {topic:4,fa:"ورودی و کنترل سطح",en:"Inlet & level",pose:[-41,7.5,229,-48,2.4,222,52]},
  ],
  aeration: [
    {topic:3,fa:"هواده و گردش آب",en:"Paddlewheel",pose:[-10,6,198,-17,2.5,192,52]},
    {topic:3,fa:"فیلتراسیون",en:"Recirculation filter",pose:[-50.82,5.25,201.65,-50.97,3.54,198,46]},
    {topic:5,fa:"پخش خوراک",en:"Feed dispenser",pose:[-33,5.4,191,-36.4,3.8,188,51]},
  ],
  fish: [
    {topic:6,fa:"دوربین زیر آب",en:"Underwater camera",pose:[-34.43,1.48,189.59,-35.66,1.65,188.7,41],via:[dive],minHeight:.6},
    {topic:7,overlay:"fish",fa:"اندازه‌گیری ماهی‌ها",en:"Sizing the shoal",pose:[-32,1.23,192,-31,1.64,183,56],via:[dive],minHeight:.6,seconds:10},
    {topic:8,fa:"زیست‌توده و رشد",en:"Biomass & growth",pose:[-36,6.6,194,-33,1.7,186,52]},
  ],
};
export const frameId = (id:string, subject:number) => {
  const asset = id === "overview" ? introScenes[subject].asset : subject;
  return asset ? id+"-"+asset : id;
};
