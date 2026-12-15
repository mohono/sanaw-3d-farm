type Example = { fa: string; en: string; formula: string };

function example(formula: string, fa: string, en: string): Example {
  return { fa, en, formula };
}

// Worked examples are snapshots. Keep assumed inputs distinct from meter totals and clip durations.
const examples: Record<string, Example[]> = {
  overview: [
    example("12,000 kg ÷ 4,000 m³ = 3 kg/m³",
      "بهره‌وری آب آبیاری از تقسیم وزن محصول قابل فروش بر حجم آب مصرفی همان فصل به دست می‌آید.",
      "Irrigation water productivity divides the marketable harvest by water applied during the same season."),
  ],
  platform: [
    example("28.3 °C − 26.5 °C = 1.8 °C",
      "اختلاف دو قرائت نمایش دفتر، مقدار کاهش دما را پس از روشن شدن فن نشان می‌دهد.",
      "The difference between the two office readings shows the temperature decrease after the fan starts."),
  ],
  hardware: [
    example("180 s ÷ 60 s/min = 3 min",
      "زمان فرمان رله بر حسب ثانیه است. پیش از اجرا، آن را با زمان‌بندی دقیقه‌ای تطبیق دهید.",
      "The relay timer takes seconds. Compare its duration with the schedule in minutes before starting."),
  ],
  "greenhouse-irrigation": [
    example("ΔP = 3.12 bar − 2.50 bar = 0.62 bar",
      "برای محاسبهٔ افت فشار، فشار خروجی فیلتر را از فشار ورودی همان لحظه کم کنید.",
      "Pressure drop is inlet pressure minus outlet pressure measured at the same time."),
    example("V = Q × t = 12.4 m³/h × 0.25 h = 3.10 m³",
      "اگر دبی نمونهٔ دبی‌سنج ۱۵ دقیقه ثابت بماند، این حجم تحویل می‌شود. در دبی متغیر، اختلاف قرائت کنتور را بگیرید.",
      "Assume the sample meter flow stays constant for 15 minutes. If flow varies, use the change in the totalizer."),
  ],
  fertigation: [
    example("20 L ÷ 100 L × 100 = 20%",
      "حجم زه‌آب جمع‌شده را بر حجم محلول ورودی همان ردیف در یک بازه تقسیم کنید تا سهم زه‌آب مشخص شود.",
      "Drainage fraction compares collected runoff with solution applied to the same row over the same period."),
    example("2.4 mS/cm − 2.0 mS/cm = 0.4 mS/cm",
      "در مثالی با اسیدیتهٔ ورودی ۵٫۹، هدایت الکتریکی زه‌آب از ورودی بیشتر است. هر دو نمونه را در دمای مرجع یکسان بسنجید.",
      "With an illustrative feed pH of 5.9, drainage conductivity exceeds feed conductivity. Compare both at the same reference temperature."),
  ],
  climate: [
    example("VPD ≈ 3.8465 kPa × (1 − 0.58) ≈ 1.62 kPa",
      "در دمای ۲۸٫۳ درجهٔ سلسیوس، فشار بخار اشباع هوا را در یک منهای کسر رطوبت نسبی ضرب کنید. برای محاسبه در سطح برگ، دمای برگ هم لازم است.",
      "At 28.3 °C, multiply saturation vapour pressure by one minus fractional relative humidity. A leaf-level estimate also needs leaf temperature."),
  ],
  "crop-health": [
    example("8 × 0.120 kg = 0.96 kg",
      "تعداد میوه‌های بوته را در میانگین وزن پیش‌بینی‌شدهٔ هر میوه هنگام برداشت ضرب کنید.",
      "Estimate plant yield by multiplying fruit count by expected mean weight at harvest."),
  ],
  energy: [
    example("E = P × t = 39 W × 4 h = 156 Wh",
      "اگر توان خورشیدی چهار ساعت ثابت بماند، انرژی ورودی پیش از تلفات شارژ چنین خواهد بود.",
      "Assuming constant solar power for four hours, this is the energy supplied before charging losses."),
    example("40.5 Ah ÷ 50 Ah × 100 = 81%",
      "برای نمونه، شارژ باقی‌مانده را بر ظرفیت قابل استفاده بر حسب آمپرساعت تقسیم کنید. ولتاژ ۱۲٫۶ ولت به‌تنهایی درصد شارژ را تعیین نمی‌کند.",
      "Divide remaining charge by usable capacity in ampere-hours. These assumed capacities illustrate the reported charge. Voltage alone cannot establish it."),
  ],
  zoning: [
    example("3 m ÷ 100 m × 100 = 3%",
      "برای محاسبهٔ شیب، اختلاف ارتفاع دو نقطه را بر فاصلهٔ افقی آن‌ها تقسیم کنید.",
      "Calculate slope from the change in elevation divided by horizontal distance."),
  ],
  "orchard-irrigation": [
    example("537 m³ − 534 m³ = 3 m³",
      "عدد پایانی کنتور از نمایش باغ است. اگر عدد آغازین ۵۳۴ باشد و مسیر دیگری باز نباشد، سهم این قطعه سه مترمکعب است.",
      "The orchard clip provides the closing total. Assume an opening reading of 534 m³ and no flow to other plots."),
  ],
  "field-intelligence": [
    example("7.4 mm/day − 2.0 mm/day = 5.4 mm/day",
      "در این مثال، تبخیر و تعرق روزانه را ۷٫۴ و بارش مؤثر را ۲ میلی‌متر فرض کنید. برای برنامهٔ نهایی، ذخیرهٔ خاک و راندمان آبیاری هم لازم است.",
      "Assume daily crop evapotranspiration of 7.4 mm and 2 mm of effective rain. Account for stored soil water and irrigation efficiency before scheduling."),
    example("NDVI = (0.556 − 0.244) ÷ (0.556 + 0.244) = 0.39",
      "تفاضل بازتاب فروسرخ نزدیک و قرمز را بر مجموع آن‌ها تقسیم کنید. این شاخص بدون واحد است.",
      "Divide the difference between near-infrared and red reflectance by their sum. The index is dimensionless."),
  ],
  pests: [
    example("16 ÷ 7 days ≈ 2.29/day",
      "تعداد حشرات شکارشده در یک تله را بر هفت روز فعالیت آن تقسیم کنید.",
      "Divide the catch of 16 insects by seven active trap days to find the daily average."),
  ],
  guidance: [
    example("300 cm − 292 cm = 8 cm",
      "فاصلهٔ مرکز دو گذر موازی را از عرض کار کم کنید تا پهنای نوار تکراری مشخص شود.",
      "Subtract the spacing between parallel pass centres from the working width to find the overlap."),
  ],
  "livestock-records": [
    example("(441 kg − 420 kg) ÷ 30 days = 0.70 kg/day",
      "برای محاسبهٔ افزایش وزن روزانه، اختلاف وزن همان دام را بر تعداد روزهای بین دو توزین تقسیم کنید.",
      "Average daily gain is the change in the same animal’s weight divided by elapsed days."),
  ],
  herd: [
    example("(8 − 5) ÷ 8 × 100 = 37.5%",
      "کاهش مراجعه به آخور را نسبت به تعداد معمول همان دام در یک روز بسنجید.",
      "Express the drop in daily feed visits relative to this animal’s usual daily count."),
  ],
  milk: [
    example("(12 L − 10 L) ÷ 12 L × 100 ≈ 16.7%",
      "افت حجم شیر را نسبت به نوبت مبنا بسنجید و فاصلهٔ بین دوشش‌ها را در نظر بگیرید.",
      "Measure the shortfall against the reference milking, allowing for the interval between sessions."),
  ],
  barn: [
    example("THI = 82.94 − (0.55 − 0.0055 × 58) × (82.94 − 58) ≈ 77.2",
      "در این روش، دمای ۲۸٫۳ درجهٔ سلسیوس به ۸۲٫۹۴ درجهٔ فارنهایت تبدیل می‌شود. رطوبت نسبی را به درصد وارد کنید.",
      "This calculation converts 28.3 °C to 82.94 °F and uses relative humidity as a percentage."),
  ],
  "poultry-climate": [
    example("45° − (−45°) = 90°",
      "اختلاف زاویهٔ ابتدا و انتهای حرکت را با دامنهٔ ثبت‌شدهٔ حسگر سینی تطبیق دهید.",
      "Check the tray sensor’s measured travel against the difference between the two end positions."),
  ],
  feed: [
    example("500 kg + 200 kg − 150 kg = 550 kg",
      "برای کنترل موجودی سیلو، دریافت را به موجودی اول روز اضافه و دان تحویلی به سالن را کم کنید.",
      "Reconcile silo stock by adding deliveries to opening stock and subtracting feed issued to the house."),
  ],
  flock: [
    example("CV = 0.12 kg ÷ 1.50 kg × 100 = 8%",
      "ضریب تغییرات، انحراف معیار وزن را نسبت به میانگین همان نمونه نشان می‌دهد.",
      "The coefficient of variation compares the standard deviation of weights with the sample mean."),
    example("FCR = 1,600 kg ÷ (1,500 kg − 500 kg) = 1.60",
      "در مثال بدون تلفات و جابه‌جایی، برای یک کیلوگرم افزایش وزن زنده ۱٫۶ کیلوگرم دان مصرف شده است.",
      "Assuming no losses or transfers, each kilogram of live weight gain took 1.60 kg of feed."),
    example("2 ÷ 1,000 × 100 = 0.2%",
      "در مثالی جدا، دو مورد تلفات را بر جمعیت هزارقطعه‌ای ابتدای روز تقسیم کنید.",
      "A separate mortality example uses two deaths among 1,000 birds present at the start of the day."),
  ],
  eggs: [
    example("900 ÷ 1,000 × 100 = 90%",
      "مخرج نرخ تولید روزانه، تعداد مرغ‌های تخم‌گذار حاضر در همان روز است.",
      "Hen-day production uses the number of laying hens present that day as its denominator."),
    example("18 ÷ 900 × 100 = 2%",
      "برای نرخ رد، شمار تخم‌مرغ‌های معیوب را بر کل تخم‌مرغ‌های بازرسی‌شده تقسیم کنید.",
      "For the rejection rate, divide defective eggs by all eggs inspected."),
  ],
  pond: [
    example("480 µS/cm × (1 mS ÷ 1,000 µS) = 0.48 mS/cm",
      "برای مقایسهٔ هدایت الکتریکی دو نمایشگر، میکروزیمنس بر سانتی‌متر را به میلی‌زیمنس بر سانتی‌متر تبدیل کنید.",
      "Convert microsiemens per centimetre to millisiemens per centimetre to compare conductivity displays."),
  ],
  aeration: [
    example("3 × 1.5 kW = 4.5 kW",
      "هنگام استراحت هواده چهارم، اگر هر موتور فعال ۱٫۵ کیلووات برق بکشد، مجموع توان ورودی ۴٫۵ کیلووات است.",
      "While the fourth aerator rests, assume each running motor draws 1.5 kW to estimate total input power."),
    example("480 kg × 0.02/day = 9.6 kg/day",
      "در این مثال فرضی، جیرهٔ روزانه دو درصد زیست‌توده است. جیرهٔ واقعی را با گونه، دما و اشتها تنظیم کنید.",
      "This example assumes a daily ration of 2% of biomass. Actual rations depend on species, temperature and appetite."),
  ],
  fish: [
    example("800 × 0.60 kg = 480 kg",
      "تعداد ماهی زنده را در میانگین وزن نمونه ضرب کنید تا زیست‌تودهٔ حوضچه برآورد شود.",
      "Estimated pond biomass is the live fish count times the sampled mean weight."),
    example("FCR = 280 kg ÷ (480 kg − 280 kg) = 1.40",
      "برای دورهٔ نمونه، خوراک مصرفی را بر افزایش ۲۰۰ کیلوگرمی زیست‌توده تقسیم کنید.",
      "Divide feed consumed during the example period by the 200 kg gain in biomass."),
  ],
  hive: [
    example("43.2 kg − 42.0 kg = +1.2 kg",
      "اختلاف دو توزین هم‌ساعت، تغییر وزن کل کندو را پیش از اصلاح بابت قاب و خوراک نشان می‌دهد.",
      "Same-hour readings give the whole hive’s weight change before adjusting for added frames and feed."),
  ],
  bees: [
    example("(120 − 80) ÷ 120 × 100 ≈ 33.3%",
      "افت شمار ورود را در دو بازهٔ یک‌ساعته با شرایط هوایی مشابه مقایسه کنید.",
      "Compare the decline in arrival counts across two one-hour periods with similar weather."),
  ],
  apiary: [
    example("10.2 kg − 2 kg = 8.2 kg",
      "برای محاسبهٔ عسل خالص، وزن ظرف خالی را از وزن ظرف پر کم کنید.",
      "Net honey yield is the filled container weight minus the empty container weight."),
  ],
  machinery: [
    example("48 L ÷ 6 ha = 8 L/ha",
      "برای محاسبهٔ مصرف سوخت در هکتار، مساحت هم‌پوشانی را فقط یک بار در نظر بگیرید.",
      "For fuel use per hectare, count overlapping ground only once in the worked area."),
  ],
  storage: [
    example("600 kg ÷ 0.5 h = 1,200 kg/h",
      "وزن محصول بسته‌بندی‌شده را بر زمان سپری‌شده با احتساب توقف‌ها تقسیم کنید تا نرخ واقعی خط مشخص شود.",
      "Divide packed output by elapsed time including stops to find effective throughput."),
  ],
  delivery: [
    example("30 km ÷ 60 km/h = 0.5 h",
      "زمان حرکت از تقسیم مسافت باقی‌مانده بر سرعت میانگین به دست می‌آید. مدت توقف را جدا اضافه کنید.",
      "Divide remaining distance by mean driving speed, then add scheduled stop time separately."),
  ],
};

export function engineering(id: string): Example[] {
  return Object.hasOwn(examples, id) ? examples[id] : [];
}
