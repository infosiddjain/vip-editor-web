"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize2,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Scissors,
  Trash2,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react";
import { SWATCHES } from "../../lib/editor/textModel";
import {
  formatTime,
  offsetOf,
  ppsToSlider,
  sliderToPps,
  timelineZoomBounds,
  totalLength,
  type Segment,
} from "../../lib/editor/timeline";

export type StudioTool = {
  key: string;
  label: string;
  icon: LucideIcon;
  hint?: string;
};

export type StudioOption<T> = {
  value: T;
  label: string;
  icon?: LucideIcon;
};

export function StudioChip({
  label,
  icon: Icon,
  active = false,
  hint,
  onClick,
  disabled,
}: {
  label: string;
  icon?: LucideIcon;
  active?: boolean;
  hint?: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={hint}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
        active
          ? "border-accent bg-primary text-blush shadow-sm"
          : "border-studio-border bg-studio-alt text-blush/90 hover:border-accent/60 hover:text-white"
      }`}
    >
      {Icon && <Icon size={14} className={active ? "text-accent" : "text-soft"} />}
      <span>{label}</span>
    </button>
  );
}

export function StudioChipGroup<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: StudioOption<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(o => (
        <StudioChip
          key={String(o.value)}
          label={o.label}
          icon={o.icon}
          active={value === o.value}
          onClick={() => onChange(o.value)}
        />
      ))}
    </div>
  );
}

export function StudioSliderRow({
  label,
  value,
  min,
  max,
  step = 0.01,
  format = v => String(v),
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="flex items-center justify-between text-xs font-medium text-blush">
        <span>{label}</span>
        <span className="font-mono text-soft">{format(value)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="studio-range h-1.5 w-full cursor-pointer rounded-lg bg-studio-alt"
      />
    </label>
  );
}

export function ColorSwatches({
  value,
  onChange,
}: {
  value: string;
  onChange: (c: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {SWATCHES.map(c => (
        <button
          key={c}
          type="button"
          aria-label={`Colour ${c}`}
          onClick={() => onChange(c)}
          className={`grid size-7 place-items-center rounded-full border-2 transition ${
            value === c ? "scale-110 border-accent" : "border-transparent hover:scale-105"
          }`}
        >
          <span
            className="size-5 rounded-full border border-white/20"
            style={{ backgroundColor: c }}
          />
        </button>
      ))}
    </div>
  );
}

export function TrimControls({
  start,
  end,
  duration,
  onChange,
}: {
  start: number;
  end: number;
  duration: number;
  onChange: (start: number, end: number) => void;
}) {
  const max = Math.max(duration, 0.5);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <StudioSliderRow
        label="Start"
        value={start}
        min={0}
        max={max}
        step={0.1}
        format={formatTime}
        onChange={v => onChange(Math.min(v, Math.max(0, end - 0.5)), end)}
      />
      <StudioSliderRow
        label="End"
        value={end}
        min={0}
        max={max}
        step={0.1}
        format={formatTime}
        onChange={v => onChange(start, Math.max(v, Math.min(max, start + 0.5)))}
      />
    </div>
  );
}

export function WavePeaks({
  peaks,
  perSecond,
  start,
  end,
  height = 48,
  color = "#D9B1C7",
}: {
  peaks: number[];
  perSecond: number;
  start: number;
  end: number;
  height?: number;
  color?: string;
}) {
  if (!peaks.length) return null;
  const i0 = Math.max(0, Math.floor(start * perSecond));
  const i1 = Math.min(peaks.length, Math.ceil(end * perSecond));
  const slice = peaks.slice(i0, Math.max(i1, i0 + 1));
  const step = Math.max(1, Math.floor(slice.length / 80));
  const bars: number[] = [];
  for (let i = 0; i < slice.length; i += step) {
    bars.push(slice[i]);
  }
  return (
    <div
      className="flex h-full w-full items-center gap-[2px] px-1"
      style={{ height }}
      aria-hidden="true"
    >
      {bars.map((p, idx) => (
        <span
          key={idx}
          className="flex-1 rounded-full"
          style={{
            backgroundColor: color,
            height: `${Math.max(14, Math.round(p * 100))}%`,
            opacity: 0.85,
          }}
        />
      ))}
    </div>
  );
}

export function SegmentList({
  segments,
  selected,
  noun = "Clip",
  onSelect,
  onDelete,
}: {
  segments: Segment[];
  selected: number;
  noun?: string;
  onSelect: (index: number, timelineStart: number) => void;
  onDelete: (index: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-semibold tracking-wide text-soft uppercase">
        {noun}s ({segments.length}) — click to jump or delete
      </p>
      <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
        {segments.map((s, i) => {
          const isSel = i === selected;
          const startOnTimeline = offsetOf(segments, i);
          return (
            <div
              key={`${i}-${s.start}-${s.end}`}
              className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs transition ${
                isSel
                  ? "border-accent bg-primary/60 text-white"
                  : "border-studio-border bg-studio-alt text-blush hover:border-accent/50"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(i, startOnTimeline)}
                className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
              >
                <span className="font-semibold">
                  {noun} {i + 1}
                </span>
                <span className="truncate font-mono text-[11px] text-soft">
                  {formatTime(s.start)} – {formatTime(s.end)} ({formatTime(s.end - s.start)})
                </span>
              </button>
              <button
                type="button"
                disabled={segments.length < 2}
                onClick={() => onDelete(i)}
                title={
                  segments.length < 2
                    ? `Split first before deleting a ${noun.toLowerCase()}`
                    : `Delete ${noun} ${i + 1}`
                }
                className="grid size-7 shrink-0 place-items-center rounded-lg border border-studio-border bg-studio-bg text-soft transition hover:border-red-400 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <Trash2 size={13} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Transport({
  time,
  total,
  playing,
  pps,
  selectedLabel,
  onToggle,
  onSeek,
  onSplit,
  onDelete,
  onZoomChange,
}: {
  time: number;
  total: number;
  playing: boolean;
  pps: number;
  selectedLabel?: string;
  onToggle: () => void;
  onSeek: (t: number) => void;
  onSplit: () => void;
  onDelete: () => void;
  onZoomChange: (nextPps: number) => void;
}) {
  const { fitPps, minPps, maxPps } = timelineZoomBounds(total);
  const sliderVal = ppsToSlider(pps, minPps, maxPps);
  const zoomLabel = `${(pps / Math.max(fitPps, 0.01)).toFixed(1)}×`;
  const step = (delta: number) => onSeek(Math.min(Math.max(0, time + delta), total));

  return (
    <div className="space-y-2 border-t border-studio-border bg-studio-surface px-4 py-2.5 text-xs text-blush">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSplit}
            title="Split at playhead (Shortcut: S)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-accent/60 bg-primary px-3 py-1.5 font-semibold text-white shadow-sm transition hover:bg-primary/90"
          >
            <Scissors size={14} className="text-accent" />
            <span>Split</span>
          </button>
          <button
            type="button"
            onClick={onDelete}
            title={`Delete ${selectedLabel ?? "selected part"}`}
            className="inline-flex items-center gap-1 rounded-lg border border-studio-border bg-studio-alt px-2.5 py-1.5 text-blush hover:border-red-400 hover:text-red-200"
          >
            <Trash2 size={14} className="text-soft" />
            <span className="hidden sm:inline">
              {selectedLabel ? `Delete ${selectedLabel}` : "Delete"}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => step(-1)}
            title="Step back 1 second"
            className="rounded-lg border border-studio-border bg-studio-alt px-2 py-1 text-[11px] font-medium text-soft hover:border-accent hover:text-white"
          >
            -1s
          </button>
          <button
            type="button"
            onClick={() => step(-0.1)}
            title="Step back 0.1 second (Left arrow)"
            className="grid size-7 place-items-center rounded-lg border border-studio-border bg-studio-alt text-soft hover:border-accent hover:text-white"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            onClick={onToggle}
            aria-label={playing ? "Pause" : "Play"}
            title="Play / Pause (Space)"
            className="grid size-9 place-items-center rounded-full bg-accent text-ink shadow transition hover:brightness-105"
          >
            {playing ? <Pause size={16} /> : <Play size={16} className="translate-x-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => step(0.1)}
            title="Step forward 0.1 second (Right arrow)"
            className="grid size-7 place-items-center rounded-lg border border-studio-border bg-studio-alt text-soft hover:border-accent hover:text-white"
          >
            <ChevronRight size={14} />
          </button>
          <button
            type="button"
            onClick={() => step(1)}
            title="Step forward 1 second"
            className="rounded-lg border border-studio-border bg-studio-alt px-2 py-1 text-[11px] font-medium text-soft hover:border-accent hover:text-white"
          >
            +1s
          </button>
        </div>

        <span className="font-mono text-xs text-blush">
          {formatTime(time)} <span className="text-soft">/ {formatTime(total)}</span>
        </span>
      </div>

      {/* Dedicated Timeline Zoom Bar */}
      <div className="flex items-center gap-2 rounded-xl border border-studio-border/80 bg-studio-bg/70 px-3 py-1.5">
        <span className="text-[11px] font-semibold text-soft">Timeline Zoom</span>
        <button
          type="button"
          onClick={() => onZoomChange(Math.max(minPps, pps / 1.6))}
          aria-label="Zoom out timeline"
          title="Zoom out timeline (-)"
          className="grid size-7 shrink-0 place-items-center rounded-lg border border-studio-border bg-studio-alt text-soft hover:border-accent hover:text-white"
        >
          <ZoomOut size={14} />
        </button>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          aria-label="Timeline zoom"
          value={sliderVal}
          onChange={e => onZoomChange(sliderToPps(Number(e.target.value), minPps, maxPps))}
          className="studio-range h-1.5 min-w-20 flex-1 cursor-pointer rounded-lg bg-studio-alt"
        />
        <button
          type="button"
          onClick={() => onZoomChange(Math.min(maxPps, pps * 1.6))}
          aria-label="Zoom in timeline"
          title="Zoom in timeline (+)"
          className="grid size-7 shrink-0 place-items-center rounded-lg border border-studio-border bg-studio-alt text-soft hover:border-accent hover:text-white"
        >
          <ZoomIn size={14} />
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(fitPps)}
          title="Fit full timeline in view"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-studio-border bg-studio-alt px-2 py-1 text-[11px] font-medium text-soft hover:border-accent hover:text-white"
        >
          <Maximize2 size={11} />
          <span>Fit</span>
        </button>
        <span className="w-10 text-right font-mono text-[11px] text-accent">{zoomLabel}</span>
      </div>
    </div>
  );
}

export type TimelineTrack = {
  key: string;
  start: number;
  end: number;
  label: string;
  color: string;
  selected?: boolean;
  onClick?: () => void;
};

const TICK_STEPS = [0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800];

export function Timeline({
  segments,
  time,
  pps,
  onSeek,
  onZoomChange,
  selected,
  onSelect,
  renderSegment,
  tracks = [],
}: {
  segments: Segment[];
  time: number;
  pps: number;
  onSeek: (t: number) => void;
  onZoomChange?: (nextPps: number) => void;
  selected: number;
  onSelect: (index: number) => void;
  renderSegment: (s: Segment, width: number) => ReactNode;
  tracks?: TimelineTrack[];
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const scrubbingRef = useRef(false);
  const pointerDownXRef = useRef(0);
  const prevPpsRef = useRef(pps);
  const [scrollWindow, setScrollWindow] = useState({ left: 0, width: 800 });

  const total = Math.max(0.1, totalLength(segments));
  const width = Math.max(320, total * pps);

  // Measure visible scroll area and keep playhead centered whenever zoom changes
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (prevPpsRef.current !== pps) {
      prevPpsRef.current = pps;
      const targetLeft = Math.max(0, time * pps - el.clientWidth / 2);
      el.scrollLeft = targetLeft;
      setScrollWindow({ left: el.scrollLeft, width: el.clientWidth || 800 });
    }
  }, [pps, time]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const updateWin = () =>
      setScrollWindow({ left: el.scrollLeft, width: el.clientWidth || 800 });
    updateWin();
    const ro = new ResizeObserver(updateWin);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const step = TICK_STEPS.find(s => s * pps >= 58) ?? 1800;
  const visStart = Math.max(0, Math.floor((scrollWindow.left - 160) / pps / step) * step);
  const visEnd = Math.min(total, Math.ceil((scrollWindow.left + scrollWindow.width + 160) / pps / step) * step);
  const ticks: number[] = [];
  for (let t = visStart; t <= visEnd + 0.0001; t += step) {
    ticks.push(Number(t.toFixed(2)));
  }

  const seekFromClientX = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.min(Math.max(clientX - rect.left, 0), width);
    onSeek(Math.min(Math.max(x / pps, 0), total));
  };

  const startScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubbingRef.current = true;
    pointerDownXRef.current = e.clientX;
    seekFromClientX(e.clientX);
  };

  const moveScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scrubbingRef.current) seekFromClientX(e.clientX);
  };

  const endScrub = () => {
    scrubbingRef.current = false;
  };

  const segmentLayouts = segments.reduce<
    { seg: Segment; index: number; offsetSec: number; left: number; w: number }[]
  >((acc, seg, index) => {
    const prev = acc[index - 1];
    const offsetSec = prev ? prev.offsetSec + (prev.seg.end - prev.seg.start) : 0;
    const left = offsetSec * pps;
    const w = Math.max(2, (seg.end - seg.start) * pps);
    acc.push({ seg, index, offsetSec, left, w });
    return acc;
  }, []);

  return (
    <div
      ref={scrollRef}
      onScroll={e => {
        const el = e.currentTarget;
        setScrollWindow({ left: el.scrollLeft, width: el.clientWidth || 800 });
      }}
      onWheel={e => {
        if ((e.ctrlKey || e.metaKey) && onZoomChange) {
          e.preventDefault();
          const { minPps, maxPps } = timelineZoomBounds(total);
          const factor = e.deltaY < 0 ? 1.25 : 1 / 1.25;
          onZoomChange(Math.min(maxPps, Math.max(minPps, pps * factor)));
        }
      }}
      className="overflow-x-auto border-t border-studio-border bg-studio-bg px-4 py-3"
    >
      <div
        ref={trackRef}
        className="relative select-none"
        style={{ width }}
        onPointerDown={startScrub}
        onPointerMove={moveScrub}
        onPointerUp={endScrub}
        onPointerCancel={endScrub}
      >
        {/* Time ruler (drag anywhere to scrub playhead) */}
        <div className="relative mb-2 h-6 cursor-ew-resize border-b border-studio-border/60">
          {ticks.map(t => (
            <div
              key={t}
              className="absolute top-0 flex flex-col items-start"
              style={{ left: t * pps }}
            >
              <span className="h-2 w-px bg-studio-border" />
              <span className="text-[10px] font-medium text-soft">
                {step < 1 ? formatTime(t) : formatTime(t).replace(/\.\d$/, "")}
              </span>
            </div>
          ))}
        </div>

        {/* Segments row (clicking/dragging seeks playhead; tap selects segment) */}
        <div className="relative h-16 cursor-ew-resize">
          {segmentLayouts.map(({ seg: s, index: i, left, w }) => (
            <button
              key={`${i}-${s.start}-${s.end}`}
              type="button"
              onClick={e => {
                if (Math.abs(e.clientX - pointerDownXRef.current) < 6) {
                  onSelect(i);
                }
              }}
              style={{ left, width: w }}
              className={`absolute top-0 h-16 overflow-hidden rounded-lg border-2 text-left transition ${
                i === selected ? "border-accent shadow" : "border-studio-border"
              }`}
            >
              {renderSegment(s, w)}
              {w >= 34 && (
                <span
                  className={`pointer-events-none absolute top-1 left-1 rounded px-1.5 py-0.5 text-[10px] font-bold shadow ${
                    i === selected
                      ? "bg-accent text-ink"
                      : "bg-black/70 text-blush"
                  }`}
                >
                  {w >= 64 ? `Clip ${i + 1}` : `#${i + 1}`}
                </span>
              )}
              {i > 0 && (
                <span className="pointer-events-none absolute top-0 bottom-0 left-0 w-0.5 bg-accent/80" />
              )}
            </button>
          ))}
        </div>

        {/* Extra tracks (text / music) */}
        {tracks.map(t => (
          <div key={t.key} className="relative mt-1.5 h-6">
            <button
              type="button"
              onClick={t.onClick}
              style={{
                left: t.start * pps,
                width: Math.max(28, (t.end - t.start) * pps),
                backgroundColor: t.color,
              }}
              className={`absolute top-0 flex h-6 items-center truncate rounded-md border px-2 text-[11px] font-medium text-white ${
                t.selected ? "border-accent" : "border-transparent"
              }`}
            >
              {t.label || "Track"}
            </button>
          </div>
        ))}

        {/* Playhead with draggable knob + live timestamp */}
        <div
          className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-accent shadow-[0_0_8px_rgba(198,162,75,0.8)]"
          style={{ left: Math.min(width, Math.max(0, time * pps)) }}
        >
          <span className="absolute -top-1 -left-2 size-4 rounded-full border-2 border-studio-bg bg-accent shadow" />
          <span className="absolute -top-0.5 left-3 rounded bg-accent px-1.5 py-0.5 font-mono text-[9px] font-bold text-ink shadow">
            {formatTime(time)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function ExportModal({
  open,
  title,
  progress,
  onCancel,
}: {
  open: boolean;
  title: string;
  progress: number;
  onCancel?: () => void;
}) {
  if (!open) return null;
  const pctNum = Math.round(Math.min(1, Math.max(0, progress)) * 100);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-3xl border border-studio-border bg-studio-surface p-6 text-blush shadow-2xl">
        <div className="mb-3 flex items-center gap-3">
          <Loader2 className="animate-spin text-accent" size={22} />
          <h3 className="font-display text-xl font-bold">{title}</h3>
        </div>
        <p className="mb-4 text-xs text-soft">
          Processing locally in your browser. Nothing is uploaded.
        </p>
        <div className="h-2.5 overflow-hidden rounded-full bg-studio-alt">
          <div
            className="h-full rounded-full bg-accent transition-all duration-150"
            style={{ width: `${pctNum}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-xs text-soft">
          <span>{pctNum}%</span>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg px-2 py-1 font-semibold text-blush hover:bg-studio-alt"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function StudioShell({
  title,
  saveLabel = "Save",
  hasMedia,
  empty,
  preview,
  transport,
  timeline,
  tools,
  activeTool,
  onToolChange,
  panel,
  onSave,
  onReset,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  saving,
  onPickFile,
  fileAccept,
  pickLabel = "Open file",
}: {
  title: string;
  saveLabel?: string;
  hasMedia: boolean;
  empty?: ReactNode;
  preview: ReactNode;
  transport?: ReactNode;
  timeline?: ReactNode;
  tools: StudioTool[];
  activeTool: string;
  onToolChange: (key: string) => void;
  panel: ReactNode;
  onSave: () => void;
  onReset: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  saving?: boolean;
  onPickFile: (file: File) => void;
  fileAccept?: string;
  pickLabel?: string;
}) {
  return (
    <div className="overflow-hidden rounded-3xl border border-studio-border bg-studio-bg text-blush shadow-2xl">
      {/* Top Studio Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-studio-border bg-studio-surface px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="rounded-lg bg-primary px-2.5 py-1 text-[11px] font-semibold tracking-wider text-accent uppercase">
            Studio
          </span>
          <h3 className="font-display text-lg font-bold text-white">{title} Editor</h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-studio-border bg-studio-alt px-3 py-1.5 text-xs font-semibold text-blush transition hover:border-accent">
            <Upload size={14} className="text-accent" />
            <span>{pickLabel}</span>
            <input
              type="file"
              accept={fileAccept}
              onChange={e => {
                const f = e.target.files?.[0];
                if (f) onPickFile(f);
                e.currentTarget.value = "";
              }}
              className="hidden"
            />
          </label>

          {hasMedia && (
            <>
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                title="Undo"
                className="grid size-8 place-items-center rounded-xl border border-studio-border bg-studio-alt text-blush transition hover:border-accent disabled:opacity-35"
              >
                <Undo2 size={14} />
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                title="Redo"
                className="grid size-8 place-items-center rounded-xl border border-studio-border bg-studio-alt text-blush transition hover:border-accent disabled:opacity-35"
              >
                <Redo2 size={14} />
              </button>
              <button
                type="button"
                onClick={onReset}
                title="Reset edits"
                className="inline-flex items-center gap-1 rounded-xl border border-studio-border bg-studio-alt px-2.5 py-1.5 text-xs font-medium text-soft transition hover:border-accent hover:text-white"
              >
                <RotateCcw size={13} />
                <span className="hidden sm:inline">Reset</span>
              </button>
              <button
                type="button"
                onClick={onSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-1.5 text-xs font-bold text-ink shadow transition hover:brightness-105 disabled:opacity-60"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                <span>{saveLabel}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {!hasMedia ? (
        <div className="min-h-[420px] bg-studio-stage p-6">{empty}</div>
      ) : (
        <>
          <div className="grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            {/* Left: Stage + Transport + Timeline */}
            <div className="flex min-w-0 flex-col border-b border-studio-border bg-studio-stage lg:border-r lg:border-b-0">
              <div className="relative flex min-h-[340px] flex-1 items-center justify-center overflow-hidden p-4 sm:min-h-[420px]">
                {preview}
              </div>
              {transport}
              {timeline}
            </div>

            {/* Right: Tool Tabs + Active Tool Panel */}
            <div className="flex min-w-0 flex-col bg-studio-surface">
              <div className="flex gap-1 overflow-x-auto border-b border-studio-border bg-studio-bg/60 p-2">
                {tools.map(t => {
                  const Icon = t.icon;
                  const on = activeTool === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      title={t.hint}
                      onClick={() => onToolChange(t.key)}
                      className={`flex shrink-0 flex-col items-center gap-1 rounded-xl px-3 py-2 text-[11px] font-semibold transition ${
                        on
                          ? "bg-primary text-blush shadow"
                          : "text-soft hover:bg-studio-alt hover:text-white"
                      }`}
                    >
                      <Icon size={16} className={on ? "text-accent" : ""} />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">{panel}</div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
