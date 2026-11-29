"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Copy,
  Crop,
  FileAudio,
  Film,
  FlipHorizontal2,
  Gauge,
  ImageDown,
  Loader2,
  Music,
  RectangleHorizontal,
  RectangleVertical,
  RotateCw,
  Scissors,
  Settings2,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  TrendingDown,
  TrendingUp,
  Type,
  Upload,
  Volume2,
  VolumeX,
  WandSparkles,
  X,
} from "lucide-react";
import Toast, { type ToastData } from "../Toast";
import {
  SPEEDS,
  duplicateAt,
  formatTime,
  locate,
  offsetOf,
  pct,
  removeAt,
  splitAt,
  timelineZoomBounds,
  titleCase,
  totalLength,
  type Segment,
} from "../../lib/editor/timeline";
import { newTextLayer, type TextLayer } from "../../lib/editor/textModel";
import useEdits from "../../lib/editor/useEdits";
import {
  VIDEO_FILTERS,
  exportVideoBlob,
  extractVideoAudioBlob,
  extractVideoPeaks,
  extractVideoThumbnails,
  generateSampleVideoUrl,
  outputSize,
  saveVideoFrameBlob,
  videoFilterToCss,
  type VideoEdits,
  type VideoFilter,
  type VideoInfo,
} from "../../lib/editor/videoEngine";
import {
  ExportModal,
  SegmentList,
  StudioChip,
  StudioChipGroup,
  StudioShell,
  StudioSliderRow,
  Timeline,
  Transport,
  TrimControls,
  WavePeaks,
  type StudioOption,
  type StudioTool,
  type TimelineTrack,
} from "./StudioPrimitives";
import TextLayerOverlay from "./TextLayerOverlay";
import TextPanel from "./TextPanel";

const PEAKS_PER_SECOND = 20;

const TOOLS: StudioTool[] = [
  { key: "edit", label: "Edit", icon: Scissors, hint: "Split, delete, copy or trim clips" },
  { key: "crop", label: "Crop", icon: Crop, hint: "Change the shape and zoom in" },
  { key: "text", label: "Text", icon: Type, hint: "Add titles that appear at chosen times" },
  { key: "audio", label: "Audio", icon: Volume2, hint: "Volume, remove sound or extract audio" },
  { key: "music", label: "Music", icon: Music, hint: "Add background music" },
  { key: "speed", label: "Speed", icon: Gauge, hint: "Slow motion or fast forward" },
  { key: "filters", label: "Filters", icon: WandSparkles, hint: "Colour looks" },
  { key: "adjust", label: "Adjust", icon: SlidersHorizontal, hint: "Brightness, contrast and colour" },
  { key: "rotate", label: "Rotate", icon: RotateCw, hint: "Turn or mirror the video" },
  { key: "more", label: "More", icon: Settings2, hint: "Fades, export quality and frame capture" },
];

const ASPECTS: StudioOption<number>[] = [
  { label: "Original", value: 0, icon: Film },
  { label: "9:16", value: 9 / 16, icon: Smartphone },
  { label: "1:1", value: 1, icon: Square },
  { label: "4:5", value: 4 / 5, icon: RectangleVertical },
  { label: "16:9", value: 16 / 9, icon: RectangleHorizontal },
];

const QUALITY: StudioOption<number>[] = [
  { label: "480p", value: 480 },
  { label: "720p HD", value: 720 },
  { label: "1080p Full HD", value: 1080 },
];

const FILTERS: StudioOption<VideoFilter>[] = (
  Object.keys(VIDEO_FILTERS) as VideoFilter[]
).map(k => ({ value: k, label: titleCase(k) }));

const INITIAL: VideoEdits = {
  segments: [],
  speed: 1,
  volume: 1,
  muted: false,
  music: null,
  rotate: 0,
  flip: false,
  aspect: 0,
  zoom: 1,
  filter: "none",
  brightness: 0,
  contrast: 1,
  saturation: 1,
  fadeIn: false,
  fadeOut: false,
  quality: 720,
  texts: [],
};

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

const VIDEO_EXTENSIONS = new Set([
  "mp4", "m4v", "mov", "mpeg", "mpg", "mpe", "mpv", "mp2", "m2v",
  "webm", "mkv", "avi", "wmv", "flv", "f4v", "3gp", "3g2",
  "ogv", "ogg", "ts", "mts", "m2ts", "vob", "divx", "xvid", "asf", "rm", "rmvb", "hevc",
]);

const isLikelyVideoFile = (file: File) => {
  if (file.type.startsWith("video/")) return true;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (VIDEO_EXTENSIONS.has(ext)) return true;
  return file.type === "";
};

export default function VideoEditor({ initialTool }: { initialTool?: string }) {
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaName, setMediaName] = useState<string>("");
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [transcodeState, setTranscodeState] = useState<{
    active: boolean;
    phase: string;
    progress: number;
  }>({ active: false, phase: "", progress: 0 });
  const [sampleLoading, setSampleLoading] = useState(false);
  const selectedFileRef = useRef<File | null>(null);
  const transcodedRef = useRef(false);
  const [info, setInfo] = useState<VideoInfo>({
    width: 1280,
    height: 720,
    duration: 0,
    hasAudio: true,
  });
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [tool, setTool] = useState(
    TOOLS.some(t => t.key === initialTool) ? initialTool! : "edit",
  );
  const [selectedText, setSelectedText] = useState<string>();
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [selectedSeg, setSelectedSeg] = useState(0);
  const [pps, setPps] = useState(50);
  const [toast, setToast] = useState<ToastData | null>(null);

  const [exportState, setExportState] = useState<{
    open: boolean;
    title: string;
    progress: number;
  }>({ open: false, title: "", progress: 0 });
  const abortRef = useRef<AbortController | null>(null);

  const { edits: e, update, undo, redo, reset, load, canUndo, canRedo } = useEdits(INITIAL);

  const videoRef = useRef<HTMLVideoElement>(null);
  const musicRef = useRef<HTMLAudioElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ w: 460, h: 360 });
  const segIndexRef = useRef(0);

  const total = totalLength(e.segments);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 40 && r.height > 40) {
        setStageSize({ w: r.width - 16, h: r.height - 16 });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [mediaUrl]);

  const loadVideoUrl = useCallback(
    (url: string, name = "video") => {
      setPlaying(false);
      setDecodeError(null);
      load();
      setThumbs([]);
      setPeaks([]);
      setSelectedText(undefined);
      setTime(0);
      setSelectedSeg(0);
      segIndexRef.current = 0;
      setMediaName(name);
      setMediaUrl(url);
    },
    [load],
  );

  const openFile = (file: File) => {
    if (!isLikelyVideoFile(file)) {
      setToast({
        type: "error",
        message: "Please choose a video file (MP4, MOV, MPEG, MKV, AVI, WebM, etc.).",
      });
      return;
    }
    selectedFileRef.current = file;
    transcodedRef.current = false;
    loadVideoUrl(URL.createObjectURL(file), file.name);
  };

  const transcodeSelectedFile = useCallback(async (file: File) => {
    transcodedRef.current = true;
    setDecodeError(null);
    setTranscodeState({
      active: true,
      phase: `Preparing ${file.name} for browser editing...`,
      progress: 0.02,
    });

    try {
      // 1. Stream file directly to local Next.js transcode endpoint with upload progress
      const jobId = await new Promise<string>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/transcode");
        xhr.setRequestHeader("Content-Type", "application/octet-stream");
        xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
        xhr.upload.onprogress = ev => {
          if (ev.lengthComputable) {
            setTranscodeState({
              active: true,
              phase: `Reading ${file.name} into local studio converter...`,
              progress: (ev.loaded / ev.total) * 0.4,
            });
          }
        };
        xhr.onload = () => {
          try {
            const data = JSON.parse(xhr.responseText) as { jobId?: string; error?: string };
            if (xhr.status >= 200 && xhr.status < 300 && data.jobId) resolve(data.jobId);
            else reject(new Error(data.error || "Failed to start local converter."));
          } catch {
            reject(new Error("Invalid response from local converter."));
          }
        };
        xhr.onerror = () => reject(new Error("Could not reach local converter."));
        xhr.send(file);
      });

      // 2. Poll local conversion progress
      while (true) {
        const res = await fetch(`/api/transcode?job=${encodeURIComponent(jobId)}`);
        const data = (await res.json()) as {
          status: "converting" | "ready" | "error";
          progress?: number;
          url?: string;
          error?: string;
        };
        if (data.status === "ready" && data.url) {
          setTranscodeState({ active: false, phase: "", progress: 1 });
          setMediaUrl(data.url);
          setToast({ type: "success", message: `${file.name} converted and ready to edit.` });
          return;
        }
        if (data.status === "error") {
          throw new Error(data.error || "Video conversion failed.");
        }
        setTranscodeState({
          active: true,
          phase: `Converting ${file.name} to browser-ready H.264 MP4...`,
          progress: 0.4 + (data.progress ?? 0) * 0.58,
        });
        await new Promise(r => setTimeout(r, 600));
      }
    } catch (err) {
      setTranscodeState({ active: false, phase: "", progress: 0 });
      const msg =
        err instanceof Error
          ? err.message
          : "This video format could not be converted automatically.";
      setDecodeError(msg);
      setToast({ type: "error", message: "Could not convert this video format." });
    }
  }, []);

  const loadSample = async () => {
    selectedFileRef.current = null;
    transcodedRef.current = false;
    setSampleLoading(true);
    try {
      const url = await generateSampleVideoUrl();
      loadVideoUrl(url, "vip-editor-sample.webm");
    } catch {
      setToast({ type: "error", message: "Could not generate sample video." });
    } finally {
      setSampleLoading(false);
    }
  };

  // Extract timeline thumbnails and audio waveform in background
  useEffect(() => {
    if (!mediaUrl || !info.duration) return;
    let live = true;
    const knownBytes = selectedFileRef.current?.size;
    (async () => {
      const [frames, wave] = await Promise.all([
        extractVideoThumbnails(mediaUrl, info.duration, 10).catch(() => []),
        extractVideoPeaks(mediaUrl, PEAKS_PER_SECOND, knownBytes).catch(() => ({
          peaks: [],
          hasAudio: true,
        })),
      ]);
      if (!live) return;
      setThumbs(frames);
      setPeaks(wave.peaks);
      setInfo(i => ({ ...i, hasAudio: wave.hasAudio }));
    })();
    return () => {
      live = false;
    };
  }, [mediaUrl, info.duration]);

  // Sync video & music playback rate and volume
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = e.speed;
    v.muted = e.muted;
    v.volume = clamp(e.volume, 0, 1);
  }, [e.muted, e.speed, e.volume]);

  useEffect(() => {
    const m = musicRef.current;
    if (!m || !e.music) return;
    m.volume = clamp(e.music.volume, 0, 1);
  }, [e.music]);

  const seekTargetRef = useRef<number | null>(null);
  const playAnchorSourceRef = useRef<number | null>(null);

  const pausePlayback = useCallback(() => {
    playAnchorSourceRef.current = null;
    videoRef.current?.pause();
    musicRef.current?.pause();
    setPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v || !e.segments.length) return;
    if (playing) {
      pausePlayback();
      return;
    }

    const loc = locate(e.segments, time);
    segIndexRef.current = loc.index;
    playAnchorSourceRef.current = loc.source;

    if (Math.abs(v.currentTime - loc.source) > 0.25) {
      seekTargetRef.current = loc.source;
      v.currentTime = loc.source;
    } else {
      seekTargetRef.current = null;
    }

    setPlaying(true);
    v.play().catch(err => {
      const name = (err as { name?: string })?.name;
      if (name !== "AbortError") {
        setPlaying(false);
        setToast({
          type: "error",
          message: `Playback could not start (${name || "media error"}).`,
        });
      }
    });
    const m = musicRef.current;
    if (m && e.music) {
      if (m.duration) m.currentTime = time % m.duration;
      m.play().catch(() => undefined);
    }
  }, [e.music, e.segments, pausePlayback, playing, time]);

  const seek = useCallback(
    (t: number, nextSegs?: Segment[]) => {
      const segs = nextSegs ?? e.segments;
      if (!segs.length) return;
      const clampedT = clamp(t, 0, totalLength(segs));
      const loc = locate(segs, clampedT);
      segIndexRef.current = loc.index;
      const v = videoRef.current;
      if (v && Math.abs(v.currentTime - loc.source) > 0.08) {
        seekTargetRef.current = loc.source;
        v.currentTime = loc.source;
      } else {
        seekTargetRef.current = null;
      }
      if (musicRef.current && musicRef.current.duration) {
        musicRef.current.currentTime = clampedT % musicRef.current.duration;
      }
      setTime(clampedT);
    },
    [e.segments],
  );

  // Segment-aware timeupdate loop (only advances timeline while actively playing & not seeking)
  const onVideoTimeUpdate = () => {
    const v = videoRef.current;
    const segs = e.segments;
    if (!v || !segs.length || !playing || v.seeking) return;

    const src = v.currentTime;
    if (playAnchorSourceRef.current !== null) {
      if (Math.abs(src - playAnchorSourceRef.current) <= 2.5) {
        playAnchorSourceRef.current = null;
      } else if (src < 1 && playAnchorSourceRef.current > 2.5) {
        v.currentTime = playAnchorSourceRef.current;
        return;
      }
    }
    if (seekTargetRef.current !== null) {
      if (Math.abs(src - seekTargetRef.current) > 1.5) {
        if (src < 0.5 && seekTargetRef.current > 2.5) {
          v.currentTime = seekTargetRef.current;
        }
        return;
      }
      seekTargetRef.current = null;
    }

    const i = Math.min(segIndexRef.current, segs.length - 1);
    if (src >= segs[i].end - 0.05) {
      if (i < segs.length - 1) {
        segIndexRef.current = i + 1;
        if (Math.abs(src - segs[i + 1].start) > 0.2) {
          seekTargetRef.current = segs[i + 1].start;
          v.currentTime = segs[i + 1].start;
        }
        setTime(offsetOf(segs, i + 1));
      } else {
        pausePlayback();
        seek(0);
      }
      return;
    }
    if (src < segs[i].start - 2.5) {
      seekTargetRef.current = segs[i].start;
      v.currentTime = segs[i].start;
      return;
    }
    setTime(offsetOf(segs, i) + Math.max(0, src - segs[i].start));
  };

  const setSegment = (patch: Partial<Segment>) =>
    update({
      segments: e.segments.map((s, i) => (i === selectedSeg ? { ...s, ...patch } : s)),
    });

  const split = () => {
    const next = splitAt(e.segments, time);
    if (!next) {
      setToast({
        type: "error",
        message: "Move the playhead inside a clip (at least 0.3s from its edges) to split.",
      });
      return;
    }
    update({ segments: next });
    setSelectedSeg(locate(next, time).index);
    seek(time, next);
    setToast({
      type: "success",
      message: `Split into ${next.length} clips. Select any clip below or on the timeline to delete it.`,
    });
  };

  const remove = (idx = selectedSeg) => {
    if (e.segments.length < 2) {
      setToast({ type: "error", message: "Split the video first before deleting a part." });
      return;
    }
    const next = removeAt(e.segments, idx);
    update({ segments: next });
    setSelectedSeg(Math.min(idx, next.length - 1));
    seek(Math.min(time, Math.max(0, totalLength(next) - 0.05)), next);
  };

  const duplicate = () => {
    update({ segments: duplicateAt(e.segments, selectedSeg) });
  };

  // Text layers
  const selectedTextLayer = e.texts.find(t => t.id === selectedText);
  const setTexts = (texts: TextLayer[]) => update({ texts });
  const changeText = (id: string, patch: Partial<TextLayer>) =>
    setTexts(e.texts.map(t => (t.id === id ? { ...t, ...patch } : t)));
  const addText = (layer: TextLayer) => {
    setTexts([...e.texts, layer]);
    setSelectedText(layer.id);
  };
  const selectText = (id?: string) => {
    setSelectedText(id);
    if (id) setTool("text");
  };

  // Exports
  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement("a"), { href: url, download: filename }).click();
  };

  const saveVideo = async () => {
    if (!mediaUrl) return;
    setPlaying(false);
    const ac = new AbortController();
    abortRef.current = ac;
    setExportState({ open: true, title: "Exporting video", progress: 0 });
    try {
      const { blob, ext } = await exportVideoBlob(
        mediaUrl,
        e,
        info,
        p => setExportState(s => ({ ...s, progress: p })),
        ac.signal,
      );
      if (!ac.signal.aborted) {
        downloadBlob(blob, `vip-editor-video.${ext}`);
        setToast({ type: "success", message: "Video exported and downloaded." });
      }
    } catch {
      if (!ac.signal.aborted) {
        setToast({ type: "error", message: "Video export failed in this browser." });
      }
    } finally {
      setExportState({ open: false, title: "", progress: 0 });
    }
  };

  const extractAudio = async () => {
    if (!mediaUrl) return;
    if (!info.hasAudio) {
      setToast({ type: "error", message: "This video has no audio track to extract." });
      return;
    }
    setExportState({ open: true, title: "Extracting audio", progress: 0.1 });
    try {
      const blob = await extractVideoAudioBlob(mediaUrl, e, p =>
        setExportState(s => ({ ...s, progress: p })),
      );
      downloadBlob(blob, "vip-editor-extracted-audio.wav");
      setToast({ type: "success", message: "Audio extracted and downloaded." });
    } catch {
      setToast({ type: "error", message: "Could not extract audio from this video." });
    } finally {
      setExportState({ open: false, title: "", progress: 0 });
    }
  };

  const saveFrame = async () => {
    if (!mediaUrl) return;
    const srcTime = locate(e.segments, time).source;
    try {
      const blob = await saveVideoFrameBlob(mediaUrl, srcTime, e, info);
      downloadBlob(blob, "vip-editor-frame.jpg");
      setToast({ type: "success", message: "Current frame saved as JPG." });
    } catch {
      setToast({ type: "error", message: "Could not save this video frame." });
    }
  };

  // Preview geometry
  const odd = e.rotate % 2 === 1;
  const natural = info.width / Math.max(1, info.height);
  const ratio = e.aspect || (odd ? 1 / natural : natural);
  const previewW = Math.max(120, Math.min(stageSize.w, stageSize.h * ratio));
  const previewH = Math.max(120, previewW / ratio);

  // Fade preview opacity
  let fadeOpacity = 1;
  if (e.fadeIn && time < 1) fadeOpacity = Math.min(fadeOpacity, time);
  if (e.fadeOut && total > 0 && time > total - 1) {
    fadeOpacity = Math.min(fadeOpacity, Math.max(0, total - time));
  }

  const visibleText = (t: TextLayer) =>
    t.id === selectedText || (time >= (t.start ?? 0) && time <= (t.end ?? Infinity));

  const tracks: TimelineTrack[] = useMemo(
    () => [
      ...e.texts.map(t => ({
        key: t.id,
        start: t.start ?? 0,
        end: t.end ?? total,
        label: t.text,
        color: "#6A1B4D",
        selected: t.id === selectedText,
        onClick: () => selectText(t.id),
      })),
      ...(e.music
        ? [
            {
              key: "music",
              start: 0,
              end: total,
              label: e.music.name,
              color: "#8E3A6C",
              onClick: () => setTool("music"),
            },
          ]
        : []),
    ],
    [e.music, e.texts, selectedText, total],
  );

  const seg = e.segments[selectedSeg];
  const outDims = outputSize(e, info);

  const panels: Record<string, React.ReactNode> = {
    edit: (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <StudioChip label="Split" icon={Scissors} hint="Cut clip at playhead" onClick={split} />
          <StudioChip
            label={`Delete Clip ${selectedSeg + 1}`}
            icon={Trash2}
            hint="Remove selected clip"
            onClick={() => remove(selectedSeg)}
          />
          <StudioChip label="Duplicate" icon={Copy} hint="Repeat selected clip" onClick={duplicate} />
        </div>
        <SegmentList
          segments={e.segments}
          selected={selectedSeg}
          noun="Clip"
          onSelect={(i, startOnTimeline) => {
            pausePlayback();
            setSelectedSeg(i);
            seek(startOnTimeline);
          }}
          onDelete={i => remove(i)}
        />
        {seg && (
          <div className="space-y-3 border-t border-studio-border pt-3">
            <p className="text-xs text-soft">
              Trim Clip {selectedSeg + 1} · {formatTime(seg.end - seg.start)}
            </p>
            <TrimControls
              start={seg.start}
              end={seg.end}
              duration={info.duration}
              onChange={(start, end) => setSegment({ start, end })}
            />
          </div>
        )}
      </div>
    ),
    crop: (
      <div className="space-y-4">
        <StudioChipGroup
          options={ASPECTS}
          value={e.aspect}
          onChange={aspect => update({ aspect })}
        />
        <StudioSliderRow
          label="Zoom"
          value={e.zoom}
          min={1}
          max={3}
          step={0.1}
          format={v => `${v.toFixed(1)}×`}
          onChange={zoom => update({ zoom })}
        />
      </div>
    ),
    text: (
      <TextPanel
        layers={e.texts}
        selected={selectedTextLayer}
        duration={total}
        onSelect={selectText}
        onAdd={() =>
          addText(newTextLayer({ start: time, end: Math.min(time + 3, Math.max(total, 1)) }))
        }
        onDuplicate={() =>
          selectedTextLayer &&
          addText({
            ...selectedTextLayer,
            id: `${Date.now()}`,
            y: Math.min(selectedTextLayer.y + 0.1, 0.9),
          })
        }
        onDelete={() => {
          setTexts(e.texts.filter(t => t.id !== selectedText));
          setSelectedText(undefined);
        }}
        onChange={patch => selectedText && changeText(selectedText, patch)}
      />
    ),
    audio: (
      <div className="space-y-4">
        {!info.hasAudio && (
          <p className="text-xs text-soft">
            This video has no sound. You can still add background music.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <StudioChip
            label={e.muted ? "Sound removed" : "Remove sound"}
            icon={e.muted ? VolumeX : Volume2}
            active={e.muted}
            onClick={() => update({ muted: !e.muted })}
          />
          <StudioChip
            label="Extract audio"
            icon={FileAudio}
            hint="Download the video's audio track"
            onClick={extractAudio}
          />
        </div>
        <StudioSliderRow
          label="Original volume"
          value={e.volume}
          min={0}
          max={2}
          step={0.05}
          format={pct}
          onChange={volume => update({ volume })}
        />
      </div>
    ),
    music: e.music ? (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-accent bg-primary px-3.5 py-1.5 text-xs font-medium text-blush">
            <Music size={14} className="text-accent" />
            <span>{e.music.name.slice(0, 22)}</span>
            <input
              type="file"
              accept="audio/*"
              onChange={ev => {
                const f = ev.target.files?.[0];
                if (f) {
                  update({
                    music: { url: URL.createObjectURL(f), name: f.name, volume: e.music?.volume ?? 0.6 },
                  });
                }
              }}
              className="hidden"
            />
          </label>
          <StudioChip
            label="Remove"
            icon={X}
            onClick={() => update({ music: null })}
          />
        </div>
        <StudioSliderRow
          label="Music volume"
          value={e.music.volume}
          min={0}
          max={1.5}
          step={0.05}
          format={pct}
          onChange={volume => update({ music: { ...e.music!, volume } })}
        />
        <p className="text-xs text-soft">
          Music loops to fill the whole video. Click its name to replace it.
        </p>
      </div>
    ) : (
      <div className="space-y-3">
        <p className="text-xs text-soft">
          Add a song or sound effect to play under your video.
        </p>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-accent/60 bg-studio-alt px-4 py-2 text-xs font-semibold text-blush hover:bg-primary">
          <Music size={15} className="text-accent" />
          <span>Add music</span>
          <input
            type="file"
            accept="audio/*"
            onChange={ev => {
              const f = ev.target.files?.[0];
              if (f) {
                update({
                  music: { url: URL.createObjectURL(f), name: f.name, volume: 0.6 },
                });
              }
            }}
            className="hidden"
          />
        </label>
      </div>
    ),
    speed: (
      <StudioChipGroup
        options={SPEEDS}
        value={e.speed}
        onChange={speed => update({ speed })}
      />
    ),
    filters: (
      <div className="space-y-3">
        <StudioChipGroup
          options={FILTERS}
          value={e.filter}
          onChange={filter => update({ filter })}
        />
        <p className="text-xs text-soft">
          Filters preview live and are baked into your exported video.
        </p>
      </div>
    ),
    adjust: (
      <div className="space-y-3">
        <StudioSliderRow
          label="Brightness"
          value={e.brightness}
          min={-0.3}
          max={0.3}
          step={0.01}
          format={v => `${v > 0 ? "+" : ""}${Math.round(v * 100)}`}
          onChange={brightness => update({ brightness })}
        />
        <StudioSliderRow
          label="Contrast"
          value={e.contrast}
          min={0.5}
          max={1.5}
          step={0.01}
          format={pct}
          onChange={contrast => update({ contrast })}
        />
        <StudioSliderRow
          label="Saturation"
          value={e.saturation}
          min={0}
          max={2}
          step={0.01}
          format={pct}
          onChange={saturation => update({ saturation })}
        />
      </div>
    ),
    rotate: (
      <div className="flex flex-wrap gap-2">
        <StudioChip
          label="Rotate 90°"
          icon={RotateCw}
          onClick={() => update({ rotate: (e.rotate + 1) % 4 })}
        />
        <StudioChip
          label="Mirror"
          icon={FlipHorizontal2}
          active={e.flip}
          onClick={() => update({ flip: !e.flip })}
        />
      </div>
    ),
    more: (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <StudioChip
            label="Fade in"
            icon={TrendingUp}
            active={e.fadeIn}
            onClick={() => update({ fadeIn: !e.fadeIn })}
          />
          <StudioChip
            label="Fade out"
            icon={TrendingDown}
            active={e.fadeOut}
            onClick={() => update({ fadeOut: !e.fadeOut })}
          />
          <StudioChip
            label="Save frame"
            icon={ImageDown}
            hint="Save current frame as JPG"
            onClick={saveFrame}
          />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-semibold text-blush">Export quality</p>
          <StudioChipGroup
            options={QUALITY}
            value={e.quality}
            onChange={quality => update({ quality })}
          />
        </div>
        <p className="text-xs text-soft">
          Final length {formatTime(total / e.speed)} · {outDims.w} × {outDims.h} px
        </p>
      </div>
    ),
  };

  return (
    <>
      <StudioShell
        title="Video"
        saveLabel="Export"
        hasMedia={Boolean(mediaUrl)}
        pickLabel="Upload video"
        onPickFile={openFile}
        tools={TOOLS}
        activeTool={tool}
        onToolChange={setTool}
        panel={panels[tool]}
        onSave={saveVideo}
        onReset={() => {
          reset({ segments: info.duration ? [{ start: 0, end: info.duration }] : [] });
          setSelectedSeg(0);
          setSelectedText(undefined);
        }}
        onUndo={undo}
        onRedo={redo}
        canUndo={canUndo}
        canRedo={canRedo}
        saving={exportState.open}
        empty={
          <div
            onDragOver={ev => ev.preventDefault()}
            onDrop={ev => {
              ev.preventDefault();
              const f = ev.dataTransfer.files?.[0];
              if (f) openFile(f);
            }}
            className="flex h-full min-h-[360px] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-studio-border/80 p-6 text-center"
          >
            <span className="grid size-16 place-items-center rounded-2xl bg-primary text-accent shadow-lg">
              <Film size={30} />
            </span>
            <div className="max-w-md space-y-1.5">
              <h4 className="font-display text-2xl font-bold text-white">Choose a video</h4>
              <p className="text-sm text-soft">
                Pick or drop any video (MP4, MOV, WebM, MPEG, MKV, AVI, 3GP) to split, trim, crop, zoom, add timed text and music, apply filters and export.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-bold text-ink shadow transition hover:brightness-105">
                <Upload size={16} />
                <span>Browse video</span>
                <input
                  type="file"
                  onChange={ev => {
                    const f = ev.target.files?.[0];
                    if (f) openFile(f);
                    ev.currentTarget.value = "";
                  }}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={loadSample}
                disabled={sampleLoading}
                className="inline-flex items-center gap-2 rounded-xl border border-studio-border bg-studio-alt px-5 py-2.5 text-sm font-semibold text-blush transition hover:border-accent disabled:opacity-60"
              >
                {sampleLoading ? <Loader2 size={16} className="animate-spin text-accent" /> : <Sparkles size={16} className="text-accent" />}
                <span>{sampleLoading ? "Generating sample..." : "Try sample video"}</span>
              </button>
            </div>
          </div>
        }
        preview={
          mediaUrl && (
            <div
              ref={stageRef}
              className="relative flex h-full w-full items-center justify-center"
              onClick={() => setSelectedText(undefined)}
            >
              <div
                style={{ width: previewW, height: previewH, opacity: fadeOpacity }}
                className="relative overflow-hidden rounded-lg bg-black shadow-2xl transition-opacity duration-100"
              >
                <div
                  style={{
                    width: odd ? previewH : previewW,
                    height: odd ? previewW : previewH,
                    position: "absolute",
                    left: "50%",
                    top: "50%",
                    transform: `translate(-50%, -50%) rotate(${e.rotate * 90}deg) scale(${
                      e.flip ? -e.zoom : e.zoom
                    }, ${e.zoom})`,
                  }}
                >
                  <video
                    ref={videoRef}
                    src={mediaUrl}
                    playsInline
                    onSeeked={() => {
                      seekTargetRef.current = null;
                    }}
                    onError={() => {
                      if (selectedFileRef.current && !transcodedRef.current) {
                        void transcodeSelectedFile(selectedFileRef.current);
                        return;
                      }
                      setDecodeError(
                        `Your browser cannot natively decode "${mediaName || "this video"}" and local conversion did not succeed.`,
                      );
                      setToast({
                        type: "error",
                        message: "This video codec is not natively supported by your browser.",
                      });
                    }}
                    onLoadedMetadata={ev => {
                      setDecodeError(null);
                      const v = ev.currentTarget;
                      const dur = Number.isFinite(v.duration) ? v.duration : 6;
                      setInfo(prev => ({
                        ...prev,
                        width: v.videoWidth || 1280,
                        height: v.videoHeight || 720,
                        duration: dur,
                      }));
                      if (!e.segments.length) {
                        update({ segments: [{ start: 0, end: dur }] }, false);
                      }
                      const { fitPps } = timelineZoomBounds(dur, stageSize.w);
                      setPps(fitPps);
                    }}
                    onTimeUpdate={onVideoTimeUpdate}
                    style={{ filter: videoFilterToCss(e) }}
                    className="h-full w-full object-cover"
                  />
                </div>

                {transcodeState.active && (
                  <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-studio-stage/95 p-6 text-center">
                    <Loader2 size={28} className="animate-spin text-accent" />
                    <div className="w-full max-w-sm space-y-2">
                      <p className="text-sm font-bold text-white">{transcodeState.phase}</p>
                      <div className="h-2.5 overflow-hidden rounded-full bg-studio-alt">
                        <div
                          className="h-full rounded-full bg-accent transition-all duration-200"
                          style={{ width: `${Math.round(transcodeState.progress * 100)}%` }}
                        />
                      </div>
                      <p className="text-xs text-soft">
                        {Math.round(transcodeState.progress * 100)}% · Runs locally on your machine
                      </p>
                    </div>
                  </div>
                )}

                {decodeError && !transcodeState.active && (
                  <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-studio-stage/95 p-6 text-center">
                    <p className="text-sm font-bold text-white">Format codec not supported in browser</p>
                    <p className="max-w-sm text-xs leading-relaxed text-soft">{decodeError}</p>
                    <div className="flex flex-wrap justify-center gap-2 pt-1">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-ink">
                        <Upload size={14} />
                        <span>Pick another video</span>
                        <input
                          type="file"
                          onChange={ev => {
                            const f = ev.target.files?.[0];
                            if (f) openFile(f);
                            ev.currentTarget.value = "";
                          }}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={loadSample}
                        className="rounded-xl border border-studio-border bg-studio-alt px-4 py-2 text-xs font-semibold text-blush hover:border-accent"
                      >
                        Try sample video
                      </button>
                    </div>
                  </div>
                )}

                {e.filter === "vignette" && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        "radial-gradient(circle, rgba(0,0,0,0) 45%, rgba(0,0,0,0.65) 100%)",
                    }}
                  />
                )}

                {e.texts.filter(visibleText).map(t => (
                  <TextLayerOverlay
                    key={t.id}
                    layer={t}
                    width={previewW}
                    height={previewH}
                    selected={t.id === selectedText}
                    onSelect={() => selectText(t.id)}
                    onMove={(x, y) => changeText(t.id, { x, y })}
                  />
                ))}
              </div>
            </div>
          )
        }
        transport={
          <Transport
            time={time}
            total={total}
            playing={playing}
            pps={pps}
            selectedLabel={`Clip ${selectedSeg + 1}`}
            onToggle={togglePlay}
            onSeek={t => {
              pausePlayback();
              seek(t);
            }}
            onSplit={split}
            onDelete={() => remove(selectedSeg)}
            onZoomChange={setPps}
          />
        }
        timeline={
          e.segments.length > 0 && (
            <Timeline
              segments={e.segments}
              time={time}
              pps={pps}
              onSeek={t => {
                pausePlayback();
                seek(t);
              }}
              onZoomChange={setPps}
              selected={selectedSeg}
              onSelect={i => {
                setSelectedSeg(i);
                setTool("edit");
              }}
              tracks={tracks}
              renderSegment={(s, segWidth) => {
                const slots = Math.max(1, Math.min(80, Math.round(segWidth / 56)));
                const dur = Math.max(0.1, info.duration);
                return (
                  <div className="flex h-full w-full flex-col bg-studio-surface">
                    <div className="flex flex-1 overflow-hidden">
                      {thumbs.length > 0 ? (
                        Array.from({ length: slots }, (_, idx) => {
                          const t = s.start + ((idx + 0.5) / slots) * (s.end - s.start);
                          const thumbIdx = Math.min(
                            thumbs.length - 1,
                            Math.max(0, Math.floor((t / dur) * thumbs.length)),
                          );
                          return (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              key={idx}
                              src={thumbs[thumbIdx]}
                              alt=""
                              className="h-full min-w-0 flex-1 object-cover"
                            />
                          );
                        })
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-primary/40 text-[10px] text-soft">
                          {formatTime(s.end - s.start)}
                        </div>
                      )}
                    </div>
                    {peaks.length > 0 && (
                      <div className="h-4 border-t border-studio-border bg-studio-alt">
                        <WavePeaks
                          peaks={peaks}
                          perSecond={PEAKS_PER_SECOND}
                          start={s.start}
                          end={s.end}
                          height={14}
                          color={e.muted ? "#47193A" : "#D9B1C7"}
                        />
                      </div>
                    )}
                  </div>
                );
              }}
            />
          )
        }
      />

      {e.music && <audio ref={musicRef} src={e.music.url} loop className="hidden" />}

      <ExportModal
        open={exportState.open}
        title={exportState.title}
        progress={exportState.progress}
        onCancel={() => abortRef.current?.abort()}
      />

      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
