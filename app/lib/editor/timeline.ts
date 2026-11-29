export type Segment = { start: number; end: number };

export const SPEEDS = [0.5, 0.75, 1, 1.5, 2].map(v => ({
  label: `${v}x`,
  value: v,
}));

export const pct = (v: number) => `${Math.round(v * 100)}%`;

export const titleCase = (k: string) =>
  k === "none" ? "Original" : k[0].toUpperCase() + k.slice(1);

export const formatTime = (s: number) => {
  const safe = Math.max(0, Number.isFinite(s) ? s : 0);
  const m = Math.floor(safe / 60);
  const sec = (safe % 60).toFixed(1).padStart(4, "0");
  return `${m}:${sec}`;
};

export const totalLength = (segs: Segment[]) =>
  segs.reduce((sum, s) => sum + Math.max(0, s.end - s.start), 0);

export const offsetOf = (segs: Segment[], index: number) =>
  totalLength(segs.slice(0, index));

export function locate(segs: Segment[], t: number) {
  let acc = 0;
  for (let i = 0; i < segs.length; i++) {
    const len = segs[i].end - segs[i].start;
    if (t < acc + len || i === segs.length - 1) {
      return {
        index: i,
        source: Math.min(segs[i].start + Math.max(t - acc, 0), segs[i].end),
      };
    }
    acc += len;
  }
  return { index: 0, source: 0 };
}

const MIN = 0.3;

export function splitAt(segs: Segment[], t: number): Segment[] | null {
  if (!segs.length) return null;
  const { index, source } = locate(segs, t);
  const s = segs[index];
  if (source - s.start < MIN || s.end - source < MIN) return null;
  return [
    ...segs.slice(0, index),
    { start: s.start, end: source },
    { start: source, end: s.end },
    ...segs.slice(index + 1),
  ];
}

export const removeAt = (segs: Segment[], index: number) =>
  segs.length > 1 ? segs.filter((_, i) => i !== index) : segs;

export const duplicateAt = (segs: Segment[], index: number) => [
  ...segs.slice(0, index + 1),
  { ...segs[index] },
  ...segs.slice(index + 1),
];

export function timelineZoomBounds(totalSeconds: number, viewportWidth = 480) {
  const dur = Math.max(0.5, totalSeconds);
  const fitPps = Math.max(0.08, (viewportWidth - 32) / dur);
  const minPps = Math.min(fitPps, 12);
  const maxPps = Math.max(minPps * 2, Math.min(300, 480_000 / dur));
  return { fitPps, minPps, maxPps };
}

export function ppsToSlider(pps: number, minPps: number, maxPps: number): number {
  if (maxPps <= minPps) return 0;
  const clamped = Math.min(Math.max(pps, minPps), maxPps);
  return Math.round((Math.log(clamped / minPps) / Math.log(maxPps / minPps)) * 100);
}

export function sliderToPps(slider: number, minPps: number, maxPps: number): number {
  if (maxPps <= minPps) return minPps;
  const t = Math.min(Math.max(slider, 0), 100) / 100;
  return minPps * Math.pow(maxPps / minPps, t);
}

