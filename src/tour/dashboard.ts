export const recordings = {
  "office-farms": ["مدیریت مزرعه‌ها", "Farm management"],
  "office-map": ["نقشهٔ مزرعه", "Farm map"],
  "office-dashboards": ["داشبورد و نمودارها", "Dashboard charts"],
  "office-reports": ["گزارش‌ها", "Reports"],
  arrival: ["کشف دستگاه‌ها", "Device discovery"],
};

type Media = keyof typeof recordings;

export const playlists: Partial<Record<string, Media[][]>> = {};
