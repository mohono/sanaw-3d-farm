import { local, RTL } from "../story/lang";

const say = (fa: string, en: string) => (RTL ? fa : en);

type Sheet = { title: string; rows: [string, string][] };
type Comparison = { title: string; rows: [string, number][] };

// Worked examples for the presenter. These are farm records and comparisons,
// separate from the product recordings and physical-device widgets.
const reports: Record<string, Sheet> = {
  "greenhouse-irrigation/3": {
    title: say("بررسی نشتی پس از بستن همهٔ شیرها", "Leak check with all valves closed"),
    rows: [
      [say("عدد کنتور هنگام بستن شیرها", "Meter at shutoff"), "3,185.000 m³"],
      [say("پنج دقیقه بعد", "Five minutes later"), "3,185.010 m³"],
      [say("مصرف خارج از برنامه", "Unscheduled use"), say("۱۰ لیتر", "10 L")],
    ],
  },
  "crop-health/8": {
    title: say("برآورد برداشت هر بوته", "Harvest forecast per plant"),
    rows: [
      [say("تعداد میوه", "Fruit count"), "8"],
      [say("میانگین وزن میوه", "Mean fruit weight"), "120 g"],
      [say("برداشت چهار روز دیگر", "Expected in four days"), "960 g"],
    ],
  },
  "orchard-irrigation/3": {
    title: say("صورت‌مصرف آب قطعه", "Plot water use"),
    rows: [
      [say("ابتدای آبیاری", "Opening reading"), "534 m³"],
      [say("پایان آبیاری", "Closing reading"), "537 m³"],
      [say("مصرف این نوبت", "Volume delivered"), "3 m³"],
    ],
  },
  "livestock-records/1": {
    title: say("پروندهٔ دام ۲۰۴", "Animal record · 204"),
    rows: [
      [say("دمای بدن در معاینه", "Exam temperature"), "38.5 °C"],
      [say("شیر آخرین نوبت", "Last milking"), "10 L"],
      [say("آخرین وزن ثبت‌شده", "Last weigh-in"), "441 kg"],
    ],
  },
  "livestock-records/6": {
    title: say("وزن‌کشی دام ۲۰۴", "Weigh-ins · 204"),
    rows: [
      [say("وزن اولیه", "Initial weight"), "420 kg"],
      [say("پس از ۳۰ روز", "After 30 days"), "441 kg"],
      [say("میانگین رشد روزانه", "Mean daily gain"), say("۷۰۰ گرم", "700 g")],
    ],
  },
  "flock/6": {
    title: say("گزارش رشد گله", "Flock growth report"),
    rows: [
      [say("دان مصرفی", "Feed used"), "1,600 kg"],
      [say("افزایش وزن گله", "Flock weight gain"), "1,000 kg"],
      [say("ضریب تبدیل خوراک", "Feed conversion ratio"), "1.60"],
    ],
  },
  "eggs/8": {
    title: say("صورت تحویل تخم‌مرغ", "Egg collection log"),
    rows: [
      [say("جمع‌آوری‌شده", "Collected"), "900"],
      [say("جداشده به دلیل ترک", "Cracked and removed"), "18"],
      [say("آمادهٔ بسته‌بندی", "Ready to pack"), "882"],
    ],
  },
  "pond/2": {
    title: say("نتیجهٔ آزمایش آب", "Water test results"),
    rows: [
      [say("شوری", "Salinity"), "0.3 g/kg"],
      [say("نیتروژن آمونیاکی کل", "Total ammonia nitrogen"), "0.12 mg N/L"],
      [say("نیتروژن نیتریت", "Nitrite nitrogen"), "0.03 mg N/L"],
    ],
  },
  "fish/8": {
    title: say("گزارش دورهٔ پرورش", "Pond production report"),
    rows: [
      [say("افزایش وزن کل ماهی‌ها", "Biomass gain"), "200 kg"],
      [say("خوراک مصرفی", "Feed used"), "280 kg"],
      [say("ضریب تبدیل خوراک", "Feed conversion ratio"), "1.40"],
    ],
  },
  "apiary/6": {
    title: say("ترتیب بازدید کندوها", "Inspection order"),
    rows: [
      ["1 · H136", say("کاهش رفت‌وآمد", "Fewer arrivals")],
      ["2 · H112", say("کاهش وزن", "Weight loss")],
      ["3 · H084", say("افزایش دما", "Temperature rise")],
    ],
  },
  "apiary/8": {
    title: say("دفتر برداشت عسل", "Honey harvest log"),
    rows: [
      [say("شناسهٔ کندو", "Hive ID"), "H135"],
      [say("وضعیت ملکه", "Queen status"), say("سالم", "Healthy")],
      [say("وزن خالص عسل", "Net honey weight"), "8.2 kg"],
    ],
  },
  "machinery/1": {
    title: say("گزارش کار ماشین‌آلات", "Operations log"),
    rows: [
      [say("سطح کار", "Area covered"), say("۶ هکتار", "6 ha")],
      [say("سوخت مصرفی", "Fuel used"), "48 L"],
      [say("مصرف در هکتار", "Fuel per hectare"), "8 L/ha"],
    ],
  },
  "storage/8": {
    title: say("فهرست بارگیری به ترتیب انقضا", "Dispatch by expiry date"),
    rows: [
      ["A17", say("۲ روز مانده", "2 days left")],
      ["A18", say("۵ روز مانده", "5 days left")],
    ],
  },
  "delivery/11": {
    title: say("سابقهٔ سری تولید", "Lot history") + " · A17",
    rows: [
      [say("گلخانهٔ مبدأ", "Origin greenhouse"), "GH-A"],
      [say("درجهٔ کیفی", "Quality grade"), "A"],
      [say("دمای ثبت‌شده در مسیر", "Recorded in transit"), "4.6 °C"],
    ],
  },
};

const comparisons: Record<string, Comparison> = {
  "overview/2": {
    title: say("برداشت قطعه‌ها به تن در هکتار", "Harvest by plot · t/ha"),
    rows: [22, 16, 20, 24].map((value, i) => [say("قطعهٔ ", "Plot ") + (i + 1), value]),
  },
  "field-intelligence/5": {
    title: say("شاخص پوشش گیاهی", "Vegetation index"),
    rows: [
      [say("پهنهٔ اول", "First zone"), 0.39],
      [say("پهنهٔ مجاور", "Adjacent zone"), 0.72],
    ],
  },
  "pests/6": {
    title: say("شمار حشرات در یک تله", "Insects per trap"),
    rows: [
      [say("هفتهٔ قبل", "Last week"), 3],
      [say("این هفته", "This week"), 16],
    ],
  },
  "herd/4": {
    title: say("مراجعه به آخور در روز", "Daily feeder visits") + " · 215",
    rows: [
      [say("روال معمول", "Usual"), 8],
      [say("امروز", "Today"), 5],
    ],
  },
  "milk/7": {
    title: say("شیر دام ۲۰۴ به لیتر", "Milk yield · 204 · L"),
    rows: [
      [say("نوبت قبل", "Previous"), 12],
      [say("این نوبت", "Current"), 10],
    ],
  },
  "bees/5": {
    title: say("ورود زنبورها در ساعت", "Arrivals per hour"),
    rows: [
      [say("شمارش قبلی", "Previous"), 120],
      [say("شمارش فعلی", "Current"), 80],
    ],
  },
};

export function Example({ step, topic }: { step: string; topic: number }) {
  const key = step + "/" + topic;
  const bars = comparisons[key];
  const sheet = reports[key];
  if (!bars && !sheet) return null;
  const max = bars && Math.max(...bars.rows.map(([, value]) => value));
  return (
    <figure className="tour-example">
      <figcaption>
        {local((bars ?? sheet).title)}
        <small>{say("مثال", "Example")}</small>
      </figcaption>
      {bars ? (
        bars.rows.map(([label, value]) => (
          <div className="comparison" key={label}>
            <span>{local(label)}</span>
            <div aria-hidden>
              <i style={{ width: (value / max) * 100 + "%" }} />
            </div>
            <bdi>{local(String(value))}</bdi>
          </div>
        ))
      ) : (
        <table aria-label={sheet.title}>
          <tbody>
            {sheet.rows.map(([label, value]) => (
              <tr key={label}>
                <th scope="row">
                  <bdi>{local(label)}</bdi>
                </th>
                <td>
                  <bdi>{local(value)}</bdi>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </figure>
  );
}
