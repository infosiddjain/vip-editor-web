"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AudioLines,
  AudioWaveform,
  Copy,
  FileAudio,
  Gauge,
  Headphones,
  Mic,
  Rewind,
  Scissors,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  Volume2,
} from "lucide-react";
import Toast, { type ToastData } from "../Toast";
import {
  createSampleAudioBuffer,
  decodeAudioFromUrl,
  exportAudioBlob,
  extractPeaksFromBuffer,
  renderProcessedAudio,
  type AudioEdits,
} from "../../lib/editor/audioEngine";
import {
  SPEEDS,
  duplicateAt,
  formatTime,
  locate,
  pct,
  removeAt,
  splitAt,
  timelineZoomBounds,
  totalLength,
  type Segment,
} from "../../lib/editor/timeline";
import useEdits from "../../lib/editor/useEdits";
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
} from "./StudioPrimitives";

const PEAKS_PER_SECOND = 20;

const TOOLS: StudioTool[] = [
  { key: "edit", label: "Edit", icon: Scissors, hint: "Split, delete, copy or trim parts" },
  { key: "speed", label: "Speed", icon: Gauge, hint: "Play slower or faster" },
  { key: "volume", label: "Volume", icon: Volume2, hint: "Make it louder or quieter" },
  { key: "effects", label: "Effects", icon: Sparkles, hint: "Bass, echo, noise removal and more" },
  { key: "voice", label: "Voice", icon: Mic, hint: "Change the pitch of voices" },
  { key: "fade", label: "Fade", icon: TrendingUp, hint: "Fade in, fade out or reverse" },
  { key: "format", label: "Format", icon: FileAudio, hint: "Choose the file type to save" },
];

const EFFECTS: StudioOption<AudioEdits["effect"]>[] = [
  { value: "none", label: "Original" },
  { value: "denoise", label: "Reduce noise", icon: AudioLines },
  { value: "normalize", label: "Normalize" },
  { value: "bass", label: "Bass boost" },
  { value: "treble", label: "Treble boost" },
  { value: "echo", label: "Echo" },
  { value: "radio", label: "Radio" },
];

const VOICE_OPTIONS: StudioOption<AudioEdits["voice"]>[] = [
  { value: "none", label: "Normal" },
  { value: "chipmunk", label: "Chipmunk" },
  { value: "higher", label: "Higher" },
  { value: "deeper", label: "Deeper" },
  { value: "monster", label: "Monster" },
];

const FORMATS: StudioOption<AudioEdits["format"]>[] = [
  { value: "m4a", label: "M4A (AAC)" },
  { value: "mp3", label: "MP3 / WAV" },
  { value: "wav", label: "WAV (Lossless)" },
];

const INITIAL: AudioEdits = {
  segments: [],
  speed: 1,
  volume: 1,
  effect: "none",
  voice: "none",
  fadeIn: false,
  fadeOut: false,
  reverse: false,
  format: "m4a",
};

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

export default function AudioEditor({ initialTool }: { initialTool?: string }) {
  const [fileName, setFileName] = useState<string>("");
  const [sourceBuffer, setSourceBuffer] = useState<AudioBuffer | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [tool, setTool] = useState(
    TOOLS.some(t => t.key === initialTool) ? initialTool! : "edit",
  );
  const [time, setTime] = useState(0); // timeline time (before speed scaling)
  const [playing, setPlaying] = useState(false);
  const [selectedSeg, setSelectedSeg] = useState(0);
  const [pps, setPps] = useState(45);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [exportState, setExportState] = useState({ open: false, progress: 0 });

  const { edits: e, update, undo, redo, reset, load, canUndo, canRedo } = useEdits(INITIAL);

  // Web Audio playback refs
  const actxRef = useRef<AudioContext | null>(null);
  const srcNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number>(0);
  const playStartWallRef = useRef(0);
  const playStartOffsetRef = useRef(0);

  const duration = sourceBuffer?.duration ?? 0;
  const total = totalLength(e.segments);

  const stopSourceOnly = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    if (srcNodeRef.current) {
      try {
        srcNodeRef.current.onended = null;
        srcNodeRef.current.stop();
      } catch {
        // already stopped
      }
      srcNodeRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    stopSourceOnly();
    setPlaying(false);
  }, [stopSourceOnly]);

  useEffect(() => () => stopSourceOnly(), [stopSourceOnly]);

  const loadBuffer = useCallback(
    (buf: AudioBuffer, name: string) => {
      stopPlayback();
      setSourceBuffer(buf);
      setFileName(name);
      setPeaks(extractPeaksFromBuffer(buf, PEAKS_PER_SECOND));
      load({ segments: [{ start: 0, end: buf.duration }] });
      setTime(0);
      setSelectedSeg(0);
      setPps(timelineZoomBounds(buf.duration).fitPps);
    },
    [load, stopPlayback],
  );

  const openFile = async (file: File) => {
    try {
      const url = URL.createObjectURL(file);
      const buf = await decodeAudioFromUrl(url);
      loadBuffer(buf, file.name);
    } catch {
      setToast({ type: "error", message: "Could not decode this audio file." });
    }
  };

  const loadSample = () => {
    const buf = createSampleAudioBuffer(8);
    loadBuffer(buf, "vip-editor-sample.wav");
  };

  // Start Web Audio playback from a timeline position with all effects/voice/reverse/fade applied
  const startPlayback = useCallback(
    async (fromTimelineTime: number) => {
      if (!sourceBuffer) return;
      stopSourceOnly();

      const processed = await renderProcessedAudio(sourceBuffer, e);
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!actxRef.current || actxRef.current.state === "closed") {
        actxRef.current = new Ctx();
      }
      const ctx = actxRef.current;
      if (ctx.state === "suspended") await ctx.resume();

      const node = ctx.createBufferSource();
      node.buffer = processed;
      node.connect(ctx.destination);

      const startProcessedSec = clamp(fromTimelineTime / e.speed, 0, processed.duration);
      playStartWallRef.current = ctx.currentTime;
      playStartOffsetRef.current = startProcessedSec;
      srcNodeRef.current = node;
      setPlaying(true);

      node.onended = () => {
        cancelAnimationFrame(rafRef.current);
        srcNodeRef.current = null;
        setPlaying(false);
        setTime(0);
      };

      node.start(0, startProcessedSec);

      const tick = () => {
        if (!actxRef.current || !srcNodeRef.current) return;
        const elapsed = actxRef.current.currentTime - playStartWallRef.current;
        const curProcessed = playStartOffsetRef.current + elapsed;
        setTime(clamp(curProcessed * e.speed, 0, totalLength(e.segments)));
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [e, sourceBuffer, stopSourceOnly],
  );

  const togglePlay = () => {
    if (playing) stopPlayback();
    else startPlayback(time);
  };

  const seek = (t: number) => {
    const next = clamp(t, 0, total);
    setTime(next);
    if (playing) startPlayback(next);
  };

  // Refresh active audio playback when edits change
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      void startPlayback(time);
    }, 0);
    return () => clearTimeout(id);
  }, [e]); // eslint-disable-line react-hooks/exhaustive-deps

  const setSegment = (patch: Partial<Segment>) =>
    update({
      segments: e.segments.map((s, i) => (i === selectedSeg ? { ...s, ...patch } : s)),
    });

  const split = () => {
    const next = splitAt(e.segments, time);
    if (!next) {
      setToast({
        type: "error",
        message: "Move the playhead inside a part (at least 0.3s from its edges) to split.",
      });
      return;
    }
    update({ segments: next });
    setSelectedSeg(locate(next, time).index);
    setTime(time);
  };

  const remove = (idx = selectedSeg) => {
    if (e.segments.length < 2) {
      setToast({ type: "error", message: "Split the audio first before deleting a part." });
      return;
    }
    const next = removeAt(e.segments, idx);
    update({ segments: next });
    setSelectedSeg(Math.min(idx, next.length - 1));
    setTime(Math.min(time, Math.max(0, totalLength(next) - 0.05)));
  };

  const duplicate = () => {
    update({ segments: duplicateAt(e.segments, selectedSeg) });
  };

  const exportAudio = async () => {
    if (!sourceBuffer) return;
    stopPlayback();
    setExportState({ open: true, progress: 0 });
    try {
      const { blob, ext } = await exportAudioBlob(sourceBuffer, e, p =>
        setExportState({ open: true, progress: p }),
      );
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement("a"), {
        href: url,
        download: `vip-editor-audio.${ext}`,
      }).click();
      setToast({
        type: "success",
        message: `Audio exported as ${ext.toUpperCase()} and downloaded.`,
      });
    } catch {
      setToast({ type: "error", message: "Could not export audio." });
    } finally {
      setExportState({ open: false, progress: 0 });
    }
  };

  const seg = e.segments[selectedSeg];

  const panels: Record<string, React.ReactNode> = {
    edit: (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <StudioChip label="Split" icon={Scissors} hint="Cut at playhead" onClick={split} />
          <StudioChip
            label={`Delete Part ${selectedSeg + 1}`}
            icon={Trash2}
            hint="Remove selected part"
            onClick={() => remove(selectedSeg)}
          />
          <StudioChip label="Duplicate" icon={Copy} hint="Repeat selected part" onClick={duplicate} />
        </div>
        <SegmentList
          segments={e.segments}
          selected={selectedSeg}
          noun="Part"
          onSelect={(i, startOnTimeline) => {
            setSelectedSeg(i);
            seek(startOnTimeline);
          }}
          onDelete={i => remove(i)}
        />
        {seg && (
          <div className="space-y-3 border-t border-studio-border pt-3">
            <p className="text-xs text-soft">
              Trim Part {selectedSeg + 1} · {formatTime(seg.end - seg.start)}
            </p>
            <TrimControls
              start={seg.start}
              end={seg.end}
              duration={duration}
              onChange={(start, end) => setSegment({ start, end })}
            />
          </div>
        )}
      </div>
    ),
    speed: (
      <StudioChipGroup
        options={SPEEDS}
        value={e.speed}
        onChange={speed => update({ speed })}
      />
    ),
    volume: (
      <StudioSliderRow
        label="Volume"
        value={e.volume}
        min={0}
        max={2}
        step={0.05}
        format={pct}
        onChange={volume => update({ volume })}
      />
    ),
    effects: (
      <div className="space-y-3">
        <StudioChipGroup
          options={EFFECTS}
          value={e.effect}
          onChange={effect => update({ effect })}
        />
        <p className="text-xs text-soft">
          Effects apply to both live playback and final export.
        </p>
      </div>
    ),
    voice: (
      <div className="space-y-3">
        <StudioChipGroup
          options={VOICE_OPTIONS}
          value={e.voice}
          onChange={voice => update({ voice })}
        />
        <p className="text-xs text-soft">
          Changes pitch without changing speed. Applied live and on export.
        </p>
      </div>
    ),
    fade: (
      <div className="flex flex-wrap gap-2">
        <StudioChip
          label="Fade in"
          icon={TrendingUp}
          hint="Sound rises over the first 2 seconds"
          active={e.fadeIn}
          onClick={() => update({ fadeIn: !e.fadeIn })}
        />
        <StudioChip
          label="Fade out"
          icon={TrendingDown}
          hint="Sound softens over the last 2 seconds"
          active={e.fadeOut}
          onClick={() => update({ fadeOut: !e.fadeOut })}
        />
        <StudioChip
          label="Reverse"
          icon={Rewind}
          hint="Play the audio backwards"
          active={e.reverse}
          onClick={() => update({ reverse: !e.reverse })}
        />
      </div>
    ),
    format: (
      <div className="space-y-3">
        <StudioChipGroup
          options={FORMATS}
          value={e.format}
          onChange={format => update({ format })}
        />
        <p className="text-xs text-soft">
          Final length {formatTime(total / e.speed)}
        </p>
      </div>
    ),
  };

  return (
    <>
      <StudioShell
        title="Audio"
        saveLabel="Export"
        hasMedia={Boolean(sourceBuffer)}
        pickLabel="Upload audio"
        onPickFile={openFile}
        tools={TOOLS}
        activeTool={tool}
        onToolChange={setTool}
        panel={panels[tool]}
        onSave={exportAudio}
        onReset={() => {
          stopPlayback();
          reset({ segments: duration ? [{ start: 0, end: duration }] : [] });
          setSelectedSeg(0);
          setTime(0);
        }}
        onUndo={undo}
        onRedo={redo}
        canUndo={canUndo}
        canRedo={canRedo}
        saving={exportState.open}
        empty={
          <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-4 text-center">
            <span className="grid size-16 place-items-center rounded-2xl bg-primary text-accent shadow-lg">
              <Headphones size={30} />
            </span>
            <div className="max-w-md space-y-1.5">
              <h4 className="font-display text-2xl font-bold text-white">
                Choose an audio file
              </h4>
              <p className="text-sm text-soft">
                Pick a song, voice note or recording to cut, reduce noise, change voice pitch, fade, reverse and export.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-bold text-ink shadow transition hover:brightness-105">
                <Upload size={16} />
                <span>Browse files</span>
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
                className="inline-flex items-center gap-2 rounded-xl border border-studio-border bg-studio-alt px-5 py-2.5 text-sm font-semibold text-blush transition hover:border-accent"
              >
                <Sparkles size={16} className="text-accent" />
                <span>Try sample audio</span>
              </button>
            </div>
          </div>
        }
        preview={
          sourceBuffer && (
            <div className="flex flex-col items-center gap-3 px-6 text-center">
              <div className="grid size-28 place-items-center rounded-3xl border border-accent/60 bg-primary shadow-xl">
                <AudioWaveform
                  size={46}
                  className={`text-accent ${playing ? "animate-pulse" : ""}`}
                />
              </div>
              <p className="max-w-xs truncate text-base font-semibold text-white">
                {fileName}
              </p>
              <p className="text-xs text-soft">
                {formatTime(duration)} original · {e.segments.length} part
                {e.segments.length === 1 ? "" : "s"}
                {e.effect !== "none" ? ` · ${EFFECTS.find(x => x.value === e.effect)?.label}` : ""}
                {e.voice !== "none" ? ` · ${VOICE_OPTIONS.find(x => x.value === e.voice)?.label}` : ""}
                {e.reverse ? " · Reversed" : ""}
              </p>
            </div>
          )
        }
        transport={
          <Transport
            time={time}
            total={total}
            playing={playing}
            pps={pps}
            selectedLabel={`Part ${selectedSeg + 1}`}
            onToggle={togglePlay}
            onSeek={seek}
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
              onSeek={seek}
              onZoomChange={setPps}
              selected={selectedSeg}
              onSelect={i => {
                setSelectedSeg(i);
                setTool("edit");
              }}
              renderSegment={s => (
                <div className="flex h-full w-full items-center bg-studio-alt">
                  <WavePeaks
                    peaks={peaks}
                    perSecond={PEAKS_PER_SECOND}
                    start={s.start}
                    end={s.end}
                    height={52}
                    color="#D9B1C7"
                  />
                </div>
              )}
            />
          )
        }
      />

      <ExportModal
        open={exportState.open}
        title="Exporting audio"
        progress={exportState.progress}
      />

      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
