import { t, type Tx } from "./lang";

// The tour's words that are not the platform's: the farm as it is run today, and at each stop the old
// way of doing the job, before the platform does it. Each is shown over the farm while its keys play
// (tour/chapters.ts, `caption`). Plain statements about traditional farming, and nothing about SANAW
// that its public copy doesn't say.

export type CaptionId = "today1" | "today2" | "ghBefore" | "orBefore" | "wxBefore";

type Caption = { eyebrow: Tx; title: Tx; text: Tx };

const TODAY: Tx = { en: "Today", fa: "امروز" };
const OLD: Tx = { en: "The old way", fa: "روش سنتی" };

const CAPTIONS: Record<CaptionId, Caption> = {
  today1: {
    eyebrow: TODAY,
    title: { en: "A farm run by hand", fa: "مزرعه‌ای که با دست اداره می‌شود" },
    text: {
      en: "Pumps switched on by hand, valves opened on fixed hours, the weather read off instruments every morning.",
      fa: "پمپ‌ها با دست روشن می‌شوند، شیرها در ساعت‌های ثابت باز می‌شوند و هوا هر صبح از روی ابزارها خوانده می‌شود.",
    },
  },
  today2: {
    eyebrow: TODAY,
    title: { en: "Decisions by eye and by the calendar", fa: "تصمیم با چشم و تقویم" },
    text: {
      en: "Nobody sees the whole farm at once, and nobody is told when something goes wrong.",
      fa: "هیچ‌کس کل مزرعه را یک‌جا نمی‌بیند و وقتی چیزی خراب می‌شود به کسی خبر داده نمی‌شود.",
    },
  },
  ghBefore: {
    eyebrow: OLD,
    title: { en: "Greenhouse A", fa: "گلخانهٔ الف" },
    text: {
      en: "The grower walks the house, reads the thermometer and switches the fans by hand.",
      fa: "گلخانه‌دار در گلخانه راه می‌رود، دماسنج را می‌خواند و فن‌ها را با دست روشن می‌کند.",
    },
  },
  orBefore: {
    eyebrow: OLD,
    title: { en: "The garden", fa: "باغ" },
    text: {
      en: "The drip valves open on fixed nights for fixed hours, whatever the weather did that day.",
      fa: "شیرهای قطره‌ای در شب‌های ثابت و برای ساعت‌های ثابت باز می‌شوند، هر طور که هوای آن روز بوده باشد.",
    },
  },
  wxBefore: {
    eyebrow: OLD,
    title: { en: "The weather station", fa: "ایستگاه هواشناسی" },
    text: {
      en: "Every morning someone reads the rain gauge, the evaporation pan and the thermometers, and writes them in a book.",
      fa: "هر صبح کسی باران‌سنج، تشت تبخیر و دماسنج‌ها را می‌خواند و در دفتری می‌نویسد.",
    },
  },
};

export const captionText = (id: CaptionId) => {
  const c = CAPTIONS[id];
  return { eyebrow: t(c.eyebrow), title: t(c.title), text: t(c.text) };
};
