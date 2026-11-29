import { Segment } from "./timeline";

export const AUDIO_EFFECTS = {
  none: "",
  denoise: "Reduce noise",
  normalize: "Normalize",
  bass: "Bass boost",
  treble: "Treble boost",
  echo: "Echo",
  radio: "Radio",
} as const;

export const VOICES = {
  none: 1,
  chipmunk: 1.3,
  higher: 1.12,
  deeper: 0.89,
  monster: 0.75,
} as const;

export type AudioEdits = {
  segments: Segment[];
  speed: number;
  volume: number;
  effect: keyof typeof AUDIO_EFFECTS;
  voice: keyof typeof VOICES;
  fadeIn: boolean;
  fadeOut: boolean;
  reverse: boolean;
  format: "m4a" | "mp3" | "wav";
};

function getAudioContextClass() {
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  );
}

export async function decodeAudioFromUrl(url: string): Promise<AudioBuffer> {
  const res = await fetch(url);
  const buf = await res.arrayBuffer();
  const Ctx = getAudioContextClass();
  const ctx = new Ctx();
  try {
    return await ctx.decodeAudioData(buf);
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

export function extractPeaksFromBuffer(buffer: AudioBuffer, peaksPerSecond = 20): number[] {
  const sr = buffer.sampleRate;
  const step = Math.max(1, Math.floor(sr / peaksPerSecond));
  const totalPeaks = Math.max(1, Math.ceil(buffer.duration * peaksPerSecond));
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i),
  );
  const peaks: number[] = [];

  for (let i = 0; i < totalPeaks; i++) {
    const start = i * step;
    const end = Math.min(start + step, buffer.length);
    let max = 0;
    for (let s = start; s < end; s += Math.max(1, Math.floor((end - start) / 16))) {
      for (let c = 0; c < channels.length; c++) {
        const v = Math.abs(channels[c][s] ?? 0);
        if (v > max) max = v;
      }
    }
    peaks.push(Math.min(1, max));
  }
  return peaks;
}

export function createSampleAudioBuffer(duration = 8): AudioBuffer {
  const sr = 44100;
  const len = Math.floor(sr * duration);
  const buffer = new AudioBuffer({ numberOfChannels: 2, length: len, sampleRate: sr });
  const chords = [
    [261.63, 329.63, 392.0], // C
    [220.0, 261.63, 329.63], // Am
    [174.61, 220.0, 261.63], // F
    [196.0, 246.94, 293.66], // G
  ];
  const melody = [523.25, 659.25, 587.33, 523.25, 440.0, 523.25, 587.33, 392.0];

  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const chordIdx = Math.floor((t / duration) * chords.length) % chords.length;
      const beat = t % 0.5;
      const env = Math.exp(-beat * 3.5);
      let sample = 0;
      for (const freq of chords[chordIdx]) {
        sample += Math.sin(2 * Math.PI * freq * t) * 0.14;
      }
      const melIdx = Math.floor(t) % melody.length;
      const melEnv = Math.exp(-(t % 1) * 2.8);
      sample += Math.sin(2 * Math.PI * melody[melIdx] * (c === 0 ? 1 : 1.002) * t) * 0.22 * melEnv;
      // Subtle percussive pulse
      const kickEnv = Math.exp(-(t % 0.5) * 18);
      sample += Math.sin(2 * Math.PI * 75 * (t % 0.5)) * 0.18 * kickEnv;
      data[i] = Math.max(-0.95, Math.min(0.95, sample * (0.65 + 0.35 * env)));
    }
  }
  return buffer;
}

function pitchShiftChannel(input: Float32Array, pitch: number): Float32Array {
  if (Math.abs(pitch - 1) < 0.01) return input;
  const len = input.length;
  const out = new Float32Array(len);
  const winSize = 2048;
  const hop = 512;
  const half = winSize / 2;
  const hann = new Float32Array(winSize);
  for (let i = 0; i < winSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winSize - 1)));
  }

  for (let pos = 0; pos < len; pos += hop) {
    for (let j = 0; j < winSize; j++) {
      const outIdx = pos + j - half;
      if (outIdx < 0 || outIdx >= len) continue;
      const srcIdx = pos + (j - half) * pitch;
      const i0 = Math.floor(srcIdx);
      const frac = srcIdx - i0;
      const s0 = i0 >= 0 && i0 < len ? input[i0] : 0;
      const s1 = i0 + 1 >= 0 && i0 + 1 < len ? input[i0 + 1] : 0;
      const val = s0 + (s1 - s0) * frac;
      out[outIdx] += val * hann[j] * 0.5;
    }
  }
  return out;
}

export async function renderProcessedAudio(
  source: AudioBuffer,
  edits: AudioEdits,
  onProgress?: (p: number) => void,
): Promise<AudioBuffer> {
  onProgress?.(0.1);
  const sr = source.sampleRate;
  const chCount = source.numberOfChannels;
  const segs = edits.segments.length
    ? edits.segments
    : [{ start: 0, end: source.duration }];

  // 1. Assemble kept segments
  const segSamples = segs.map(s => {
    const startIdx = Math.max(0, Math.floor(s.start * sr));
    const endIdx = Math.min(source.length, Math.floor(s.end * sr));
    return { startIdx, len: Math.max(1, endIdx - startIdx) };
  });
  const totalSamples = segSamples.reduce((acc, s) => acc + s.len, 0);
  const assembled = new AudioBuffer({ numberOfChannels: chCount, length: totalSamples, sampleRate: sr });

  for (let c = 0; c < chCount; c++) {
    const srcData = source.getChannelData(c);
    const dstData = assembled.getChannelData(c);
    let offset = 0;
    for (const seg of segSamples) {
      dstData.set(srcData.subarray(seg.startIdx, seg.startIdx + seg.len), offset);
      offset += seg.len;
    }
    if (edits.reverse) {
      dstData.reverse();
    }
    const pitch = VOICES[edits.voice];
    if (pitch !== 1) {
      dstData.set(pitchShiftChannel(dstData, pitch));
    }
  }

  onProgress?.(0.45);

  // 2. Render speed, volume, effects, and fades with OfflineAudioContext
  const outLength = Math.max(1, Math.floor(assembled.length / edits.speed));
  const offline = new OfflineAudioContext(chCount, outLength, sr);
  const srcNode = offline.createBufferSource();
  srcNode.buffer = assembled;
  srcNode.playbackRate.value = edits.speed;

  let head: AudioNode = srcNode;

  if (edits.effect === "bass") {
    const f = offline.createBiquadFilter();
    f.type = "lowshelf";
    f.frequency.value = 180;
    f.gain.value = 8;
    head.connect(f);
    head = f;
  } else if (edits.effect === "treble") {
    const f = offline.createBiquadFilter();
    f.type = "highshelf";
    f.frequency.value = 3200;
    f.gain.value = 6;
    head.connect(f);
    head = f;
  } else if (edits.effect === "radio") {
    const hp = offline.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 300;
    const lp = offline.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 3400;
    head.connect(hp);
    hp.connect(lp);
    head = lp;
  } else if (edits.effect === "denoise") {
    const hp = offline.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 95;
    const lp = offline.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 9500;
    head.connect(hp);
    hp.connect(lp);
    head = lp;
  } else if (edits.effect === "echo") {
    const dry = offline.createGain();
    const wet = offline.createGain();
    const delay = offline.createDelay(1);
    const feedback = offline.createGain();
    const merge = offline.createGain();
    delay.delayTime.value = 0.24;
    feedback.gain.value = 0.38;
    wet.gain.value = 0.55;
    head.connect(dry);
    head.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    dry.connect(merge);
    wet.connect(merge);
    head = merge;
  }

  const volNode = offline.createGain();
  const dur = outLength / sr;
  volNode.gain.setValueAtTime(edits.volume, 0);
  if (edits.fadeIn) {
    const d = Math.min(2, dur * 0.5);
    volNode.gain.setValueAtTime(0.0001, 0);
    volNode.gain.linearRampToValueAtTime(edits.volume, d);
  }
  if (edits.fadeOut) {
    const d = Math.min(2, dur * 0.5);
    const startOut = Math.max(0, dur - d);
    volNode.gain.setValueAtTime(edits.volume, startOut);
    volNode.gain.linearRampToValueAtTime(0.0001, dur);
  }

  head.connect(volNode);
  volNode.connect(offline.destination);
  srcNode.start(0);

  const rendered = await offline.startRendering();
  onProgress?.(0.8);

  if (edits.effect === "normalize") {
    let peak = 0;
    for (let c = 0; c < rendered.numberOfChannels; c++) {
      const ch = rendered.getChannelData(c);
      for (let i = 0; i < ch.length; i++) {
        const v = Math.abs(ch[i]);
        if (v > peak) peak = v;
      }
    }
    if (peak > 0.001) {
      const scale = 0.94 / peak;
      for (let c = 0; c < rendered.numberOfChannels; c++) {
        const ch = rendered.getChannelData(c);
        for (let i = 0; i < ch.length; i++) ch[i] *= scale;
      }
    }
  } else if (edits.effect === "denoise") {
    // Simple soft noise gate
    const threshold = 0.015;
    for (let c = 0; c < rendered.numberOfChannels; c++) {
      const ch = rendered.getChannelData(c);
      for (let i = 0; i < ch.length; i++) {
        if (Math.abs(ch[i]) < threshold) ch[i] *= 0.15;
      }
    }
  }

  onProgress?.(1);
  return rendered;
}

export function encodeWavBlob(buffer: AudioBuffer): Blob {
  const numCh = buffer.numberOfChannels;
  const sr = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numCh * bytesPerSample;
  const dataSize = length * blockAlign;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  const channels = Array.from({ length: numCh }, (_, c) => buffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numCh; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([ab], { type: "audio/wav" });
}

export async function exportAudioBlob(
  source: AudioBuffer,
  edits: AudioEdits,
  onProgress?: (p: number) => void,
): Promise<{ blob: Blob; ext: string }> {
  const processed = await renderProcessedAudio(source, edits, p => onProgress?.(p * 0.7));

  if (edits.format === "m4a" && typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/mp4")) {
    const Ctx = getAudioContextClass();
    const ctx = new Ctx({ sampleRate: processed.sampleRate });
    const dest = ctx.createMediaStreamDestination();
    const src = ctx.createBufferSource();
    src.buffer = processed;
    src.connect(dest);

    const recorder = new MediaRecorder(dest.stream, { mimeType: "audio/mp4" });
    const chunks: Blob[] = [];
    recorder.ondataavailable = e => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    const done = new Promise<Blob>(resolve => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: "audio/mp4" }));
    });
    recorder.start();
    src.start();
    src.onended = () => {
      recorder.stop();
      ctx.close().catch(() => undefined);
    };
    const blob = await done;
    onProgress?.(1);
    return { blob, ext: "m4a" };
  }

  onProgress?.(1);
  return { blob: encodeWavBlob(processed), ext: "wav" };
}
