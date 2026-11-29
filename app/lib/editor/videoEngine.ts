import { TextLayer, drawTextLayersOnCanvas } from "./textModel";
import { Segment, locate, totalLength } from "./timeline";
import { encodeWavBlob, extractPeaksFromBuffer } from "./audioEngine";

export const VIDEO_FILTERS = {
  none: "",
  mono: "grayscale(1)",
  noir: "grayscale(1) contrast(1.4)",
  sepia: "sepia(0.9)",
  vivid: "saturate(1.6) contrast(1.1)",
  warm: "sepia(0.28) saturate(1.25)",
  cool: "hue-rotate(15deg) saturate(0.92) brightness(1.04)",
  fade: "contrast(0.8) brightness(1.05) saturate(0.8)",
  vignette: "vignette",
} as const;

export type VideoFilter = keyof typeof VIDEO_FILTERS;

export type VideoEdits = {
  segments: Segment[];
  speed: number;
  volume: number;
  muted: boolean;
  music: { url: string; name: string; volume: number } | null;
  rotate: number;
  flip: boolean;
  aspect: number; // 0 = original
  zoom: number;
  filter: VideoFilter;
  brightness: number; // -0.3 .. 0.3
  contrast: number; // 0.5 .. 1.5
  saturation: number; // 0 .. 2
  fadeIn: boolean;
  fadeOut: boolean;
  quality: number; // 480 | 720 | 1080
  texts: TextLayer[];
};

export type VideoInfo = {
  width: number;
  height: number;
  duration: number;
  hasAudio: boolean;
};

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

export function outputSize(e: VideoEdits, v: VideoInfo) {
  const odd = e.rotate % 2 === 1;
  const ratio = e.aspect || (odd ? v.height / v.width : v.width / v.height);
  const short = Math.min(e.quality, Math.min(v.width, v.height) || e.quality);
  return ratio >= 1
    ? { w: even(short * ratio), h: even(short) }
    : { w: even(short), h: even(short / ratio) };
}

export function videoFilterToCss(e: VideoEdits): string {
  const base = e.filter === "vignette" ? "" : VIDEO_FILTERS[e.filter];
  const bright = Math.max(0.2, 1 + e.brightness);
  return `${base} brightness(${bright}) contrast(${e.contrast}) saturate(${e.saturation})`.trim();
}

export function drawVideoFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  e: VideoEdits,
  w: number,
  h: number,
  timelineTime: number,
  totalDur: number,
) {
  ctx.save();
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, w, h);

  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 720;
  const odd = e.rotate % 2 === 1;
  const rotW = odd ? vh : vw;
  const rotH = odd ? vw : vh;

  // Cover-fit into (w, h) then apply zoom
  const coverScale = Math.max(w / rotW, h / rotH) * e.zoom;
  const drawW = vw * coverScale;
  const drawH = vh * coverScale;

  ctx.save();
  ctx.filter = videoFilterToCss(e) || "none";
  ctx.translate(w / 2, h / 2);
  ctx.rotate((e.rotate * Math.PI) / 2);
  ctx.scale(e.flip ? -1 : 1, 1);
  ctx.drawImage(video, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if (e.filter === "vignette") {
    const grad = ctx.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * 0.28,
      w / 2,
      h / 2,
      Math.max(w, h) * 0.72,
    );
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, "rgba(0,0,0,0.65)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  drawTextLayersOnCanvas(ctx, e.texts, w, h, timelineTime);

  // Fade in / fade out (1s)
  let fadeAlpha = 0;
  if (e.fadeIn && timelineTime < 1) {
    fadeAlpha = Math.max(fadeAlpha, 1 - timelineTime);
  }
  if (e.fadeOut && timelineTime > totalDur - 1) {
    fadeAlpha = Math.max(fadeAlpha, timelineTime - (totalDur - 1));
  }
  if (fadeAlpha > 0) {
    ctx.fillStyle = `rgba(0,0,0,${Math.min(1, fadeAlpha)})`;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();
}

export async function extractVideoThumbnails(
  videoUrl: string,
  duration: number,
  count = 10,
): Promise<string[]> {
  const video = document.createElement("video");
  video.src = videoUrl;
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = "anonymous";

  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = () => resolve();
    video.onerror = () => reject(new Error("Could not load video for thumbnails"));
  });

  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = Math.max(60, Math.round((160 * (video.videoHeight || 720)) / (video.videoWidth || 1280)));
  const ctx = canvas.getContext("2d")!;
  const thumbs: string[] = [];

  for (let i = 0; i < count; i++) {
    const t = Math.min(duration - 0.05, (i / count) * duration);
    video.currentTime = Math.max(0, t);
    await new Promise<void>(resolve => {
      const timer = setTimeout(resolve, 2500);
      video.onseeked = () => {
        clearTimeout(timer);
        resolve();
      };
    });
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    thumbs.push(canvas.toDataURL("image/jpeg", 0.65));
  }
  return thumbs;
}

const MAX_PEAK_DECODE_BYTES = 150 * 1024 * 1024;

export async function extractVideoPeaks(
  url: string,
  peaksPerSecond = 20,
  knownBytes?: number,
): Promise<{ peaks: number[]; hasAudio: boolean }> {
  try {
    let byteSize = knownBytes ?? 0;
    if (!byteSize && !url.startsWith("blob:")) {
      const head = await fetch(url, { method: "HEAD" }).catch(() => null);
      const len = Number(head?.headers.get("content-length") ?? 0);
      if (len > 0) byteSize = len;
    }
    if (byteSize > MAX_PEAK_DECODE_BYTES) {
      return { peaks: [], hasAudio: true };
    }

    const res = await fetch(url);
    const buf = await res.arrayBuffer();
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    try {
      const audioBuffer = await ctx.decodeAudioData(buf);
      return { peaks: extractPeaksFromBuffer(audioBuffer, peaksPerSecond), hasAudio: true };
    } finally {
      await ctx.close().catch(() => undefined);
    }
  } catch {
    return { peaks: [], hasAudio: false };
  }
}

export async function generateSampleVideoUrl(): Promise<string> {
  const w = 854;
  const h = 480;
  const fps = 30;
  const duration = 6;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const actx = new Ctx();
  const dest = actx.createMediaStreamDestination();

  // Gentle synth chord pad for the sample video
  const notes = [261.63, 329.63, 392.0, 523.25];
  const master = actx.createGain();
  master.gain.setValueAtTime(0.08, actx.currentTime);
  master.connect(dest);
  const oscs = notes.map((freq, idx) => {
    const osc = actx.createOscillator();
    osc.type = idx % 2 === 0 ? "sine" : "triangle";
    osc.frequency.value = freq;
    osc.connect(master);
    osc.start();
    return osc;
  });

  const stream = new MediaStream([
    ...canvas.captureStream(fps).getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
    ? "video/webm;codecs=vp9,opus"
    : MediaRecorder.isTypeSupported("video/mp4")
      ? "video/mp4"
      : "video/webm";

  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_500_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = e => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<Blob>(resolve => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
  });

  recorder.start();
  const startMs = performance.now();
  await new Promise<void>(resolve => {
    const tick = () => {
      const elapsed = (performance.now() - startMs) / 1000;
      if (elapsed >= duration) {
        resolve();
        return;
      }
      const p = elapsed / duration;
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, "#3A0D2C");
      g.addColorStop(0.5 + Math.sin(p * Math.PI * 2) * 0.2, "#6A1B4D");
      g.addColorStop(1, "#C6A24B");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Animated geometric rings
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(
          w * (0.25 + 0.5 * ((p + i * 0.25) % 1)),
          h * (0.5 + 0.2 * Math.sin(elapsed * 2 + i)),
          40 + i * 24,
          0,
          Math.PI * 2,
        );
        ctx.strokeStyle = "rgba(243, 230, 239, 0.25)";
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      ctx.fillStyle = "#F3E6EF";
      ctx.font = "700 44px 'Poppins-Bold', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("VIP EDITOR STUDIO", w / 2, h / 2 - 12);
      ctx.fillStyle = "#C6A24B";
      ctx.font = "500 22px 'Poppins-Medium', sans-serif";
      ctx.fillText(`Sample Clip · ${elapsed.toFixed(1)}s`, w / 2, h / 2 + 30);

      requestAnimationFrame(tick);
    };
    tick();
  });

  oscs.forEach(o => o.stop());
  recorder.stop();
  const blob = await stopped;
  await actx.close().catch(() => undefined);
  return URL.createObjectURL(blob);
}

export async function saveVideoFrameBlob(
  videoUrl: string,
  sourceTime: number,
  edits: VideoEdits,
  info: VideoInfo,
): Promise<Blob> {
  const video = document.createElement("video");
  video.src = videoUrl;
  video.muted = true;
  video.playsInline = true;
  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = () => resolve();
    video.onerror = () => reject(new Error("Could not load video frame"));
  });
  video.currentTime = Math.max(0, sourceTime);
  await new Promise<void>(resolve => {
    video.onseeked = () => resolve();
  });

  const { w, h } = outputSize(edits, info);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  drawVideoFrame(ctx, video, edits, w, h, 0, 999);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      blob => (blob ? resolve(blob) : reject(new Error("Frame capture failed"))),
      "image/jpeg",
      0.94,
    );
  });
}

export async function extractVideoAudioBlob(
  videoUrl: string,
  edits: VideoEdits,
  onProgress?: (p: number) => void,
): Promise<Blob> {
  onProgress?.(0.15);
  if (!videoUrl.startsWith("blob:")) {
    const head = await fetch(videoUrl, { method: "HEAD" }).catch(() => null);
    const len = Number(head?.headers.get("content-length") ?? 0);
    if (len > 250 * 1024 * 1024) {
      throw new Error("Video is too large for in-browser audio extraction (max 250 MB).");
    }
  }
  const res = await fetch(videoUrl);
  const arr = await res.arrayBuffer();
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arr);
  } finally {
    await ctx.close().catch(() => undefined);
  }
  onProgress?.(0.5);

  const sr = decoded.sampleRate;
  const segs = edits.segments.length ? edits.segments : [{ start: 0, end: decoded.duration }];
  const segSamples = segs.map(s => ({
    start: Math.max(0, Math.floor(s.start * sr)),
    len: Math.max(1, Math.min(decoded.length, Math.floor(s.end * sr)) - Math.max(0, Math.floor(s.start * sr))),
  }));
  const totalSamples = segSamples.reduce((a, b) => a + b.len, 0);
  const assembled = new AudioBuffer({ numberOfChannels: decoded.numberOfChannels, length: totalSamples, sampleRate: sr });
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const src = decoded.getChannelData(c);
    const dst = assembled.getChannelData(c);
    let offset = 0;
    for (const seg of segSamples) {
      dst.set(src.subarray(seg.start, seg.start + seg.len), offset);
      offset += seg.len;
    }
  }

  const outLen = Math.max(1, Math.floor(assembled.length / edits.speed));
  const offline = new OfflineAudioContext(decoded.numberOfChannels, outLen, sr);
  const srcNode = offline.createBufferSource();
  srcNode.buffer = assembled;
  srcNode.playbackRate.value = edits.speed;
  const gain = offline.createGain();
  gain.gain.value = edits.volume;
  srcNode.connect(gain);
  gain.connect(offline.destination);
  srcNode.start(0);

  const rendered = await offline.startRendering();
  onProgress?.(1);
  return encodeWavBlob(rendered);
}

export async function exportVideoBlob(
  videoUrl: string,
  edits: VideoEdits,
  info: VideoInfo,
  onProgress: (p: number) => void,
  signal?: AbortSignal,
): Promise<{ blob: Blob; ext: string }> {
  const { w, h } = outputSize(edits, info);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const video = document.createElement("video");
  video.src = videoUrl;
  video.playsInline = true;
  video.preload = "auto";
  video.playbackRate = edits.speed;
  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = () => resolve();
    video.onerror = () => reject(new Error("Could not load video for export"));
  });

  const segs = edits.segments.length ? edits.segments : [{ start: 0, end: info.duration }];
  const timelineDur = totalLength(segs);
  const outputDur = timelineDur / edits.speed;

  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const actx = new Ctx();
  const dest = actx.createMediaStreamDestination();

  // Original video audio
  const videoSrc = actx.createMediaElementSource(video);
  const videoGain = actx.createGain();
  videoGain.gain.value = edits.muted ? 0 : edits.volume;
  videoSrc.connect(videoGain);
  videoGain.connect(dest);

  // Optional background music
  let musicEl: HTMLAudioElement | null = null;
  if (edits.music) {
    musicEl = document.createElement("audio");
    musicEl.src = edits.music.url;
    musicEl.loop = true;
    await new Promise<void>(resolve => {
      musicEl!.oncanplaythrough = () => resolve();
      musicEl!.onerror = () => resolve();
      setTimeout(resolve, 1000);
    });
    const mSrc = actx.createMediaElementSource(musicEl);
    const mGain = actx.createGain();
    mGain.gain.value = edits.music.volume;
    mSrc.connect(mGain);
    mGain.connect(dest);
  }

  const stream = new MediaStream([
    ...canvas.captureStream(30).getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const mime = MediaRecorder.isTypeSupported("video/mp4;codecs=avc1")
    ? "video/mp4;codecs=avc1"
    : MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
      ? "video/webm;codecs=vp9,opus"
      : "video/webm";
  const ext = mime.startsWith("video/mp4") ? "mp4" : "webm";

  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: edits.quality >= 1080 ? 6_000_000 : edits.quality >= 720 ? 3_500_000 : 1_800_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = e => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<Blob>(resolve => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
  });

  recorder.start(250);
  if (musicEl) await musicEl.play().catch(() => undefined);

  let cancelled = false;
  signal?.addEventListener("abort", () => {
    cancelled = true;
    video.pause();
    musicEl?.pause();
    if (recorder.state !== "inactive") recorder.stop();
  });

  let segIdx = 0;
  let elapsedOutput = 0;
  let lastWall = performance.now();

  const playSegment = async (idx: number) => {
    video.currentTime = segs[idx].start;
    await new Promise<void>(resolve => {
      video.onseeked = () => resolve();
    });
    await video.play();
  };

  await playSegment(0);

  await new Promise<void>(resolve => {
    const step = async () => {
      if (cancelled) {
        resolve();
        return;
      }
      const now = performance.now();
      elapsedOutput += (now - lastWall) / 1000;
      lastWall = now;

      const timelineTime = Math.min(timelineDur, elapsedOutput * edits.speed);
      const loc = locate(segs, timelineTime);
      drawVideoFrame(ctx, video, edits, w, h, timelineTime, timelineDur);
      onProgress(Math.min(0.98, elapsedOutput / Math.max(0.1, outputDur)));

      if (video.currentTime >= segs[segIdx].end - 0.04 || loc.index > segIdx) {
        if (segIdx < segs.length - 1) {
          segIdx++;
          video.pause();
          await playSegment(segIdx);
        } else {
          resolve();
          return;
        }
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  video.pause();
  musicEl?.pause();
  if (recorder.state !== "inactive") recorder.stop();
  const blob = await stopped;
  await actx.close().catch(() => undefined);
  onProgress(1);
  return { blob, ext };
}
