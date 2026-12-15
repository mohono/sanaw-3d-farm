import { follow } from "../story/clock";
import { chapters, chapterStart, DURATION, momentSpans } from "./chapters";

/** ?at= starts the tour at a time, or a little before a platform moment (its id), for showing one stop. */
function startAt() {
  const at = typeof location !== "undefined" ? new URLSearchParams(location.search).get("at") : null;
  if (!at) return 0;
  const chapter = chapters.findIndex(c => c.id === at);
  const span = momentSpans.find((m) => m.id === at);
  if (!span && chapter >= 0) return chapterStart[chapter];
  return Math.max(0, span ? span.t0 - 3 : Number(at) || 0);
}

// Where the tour is. The rig advances it; the rail reads and jumps it.

const FADE_MS = 350;

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const tour = {
  time: 0,
  duration: DURATION,
  chapterNames: chapters.map((c) => c.id),
  playing: true,
  fading: false,
  /** false until the farm has wholly loaded and warmed up (LoadGate): the tour's clock stays at its start */
  ready: false,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  /** The chapter whose flight or subject is on screen now. */
  get chapter() {
    let c = 0;
    for (let i = 0; i < chapterStart.length; i++) if (this.time >= chapterStart[i]) c = i;
    return c;
  },
  elapsedFrom(id: string) {
    return this.time - chapterStart[this.chapterNames.indexOf(id)];
  },
  setPlaying(p: boolean) {
    this.playing = p;
    emit();
  },
  /** Go straight to a time (for scripted shots). */
  seek(t: number) {
    this.time = Math.min(Math.max(t, 0), DURATION);
    emit();
  },
  /** Go to a time through a short fade, since the camera and the farm both jump. */
  jump(t: number) {
    if (this.fading) return;
    this.fading = true;
    emit();
    setTimeout(() => {
      this.seek(t);
      this.fading = false;
      emit();
    }, FADE_MS);
  },
  /** The farm is ready: start from the beginning (or where ?at= says). */
  start() {
    this.ready = true;
    this.time = startAt();
    emit();
  },
  /** The frame's clock tick: plays through to the end, then starts again through the fade. Inside a platform moment the recording sets the time. */
  advance(delta: number) {
    if (!this.ready || !this.playing || this.fading) return;
    const before = this.chapter;
    this.time = follow(this.time, delta);
    if (this.time >= DURATION) this.jump(0);
    else if (this.chapter !== before) emit();
  },
};

if (import.meta.env.DEV) Object.assign(window, { __tour: tour });
