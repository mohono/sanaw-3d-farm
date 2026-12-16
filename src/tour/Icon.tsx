import { towerPath } from "./towerPath";
const paths = {
  tower: towerPath,
  menu: "M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1",
  close: "m6 6 12 12M18 6 6 18",
  back: "M20 12H4m7-7-7 7 7 7",
  next: "M4 12h16m-7-7 7 7-7 7",
  expand: "M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  controls: "M4 7h3m5 0h8M4 17h8m5 0h3M7 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M12 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
  play: "M7 4v16l13-8z",
  pause: "M8 5v14m8-14v14",
  replay: "M4 4v6h6M4 10a8.4 8.4 0 1 1 1.5 8",
  focus: "M8 4H4v4m12-4h4v4M8 20H4v-4m12 4h4v-4M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  down: "m6 9 6 6 6-6",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
