// Take whole, unmodified dashboard frames from the recorded SANAW workspace.
// The two languages update the flow rate at different times.
import { execFileSync } from "node:child_process";
for (const lang of ["fa", "en"]) {
  const dir = "public/platform/rec/" + lang + "/light/";
  for (const [name, seconds, recording] of [
    ["monitor-prior", "2.8", "greenhouse"],
    ["monitor-received", "5.2", "greenhouse"],
    ["flow-prior", "2.5", "weather"],
    ["flow-received", lang === "fa" ? "3.75" : "7.6", "weather"],
  ]) {
    execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      "-ss",
      seconds,
      "-i",
      dir + recording + ".mp4",
      "-frames:v",
      "1",
      "-c:v",
      "libwebp",
      "-quality",
      "96",
      "-y",
      dir + name + ".webp",
    ]);
  }
}
