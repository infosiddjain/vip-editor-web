"use client";
import { useState } from "react";
import Link from "next/link";
import {
  AudioLines,
  AudioWaveform,
  ChevronRight,
  Clapperboard,
  Crop,
  FileAudio,
  Film,
  Frame,
  Gauge,
  Image as ImageIcon,
  Lock,
  Mic,
  Music,
  RotateCw,
  Scissors,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Type,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import BrandIcon from "../components/editor/BrandIcon";
import { FEATURED, presetQuery } from "../lib/editor/social";

type EditorKey = "Photo" | "Video" | "Audio";

const EDITORS: {
  key: EditorKey;
  href: string;
  icon: LucideIcon;
  title: string;
  text: string;
}[] = [
  { key: "Photo", href: "/photo", icon: ImageIcon, title: "Photo", text: "Resize & retouch" },
  { key: "Video", href: "/video", icon: Clapperboard, title: "Video", text: "Cut, text & music" },
  { key: "Audio", href: "/audio", icon: AudioWaveform, title: "Audio", text: "Clean & effects" },
];

const QUICK_TOOLS: Record<
  EditorKey,
  { label: string; icon: LucideIcon; tool: string; href: string }[]
> = {
  Photo: [
    { label: "Crop & resize", icon: Crop, tool: "crop", href: "/photo?tool=crop" },
    { label: "Filters", icon: WandSparkles, tool: "filters", href: "/photo?tool=filters" },
    { label: "Adjust", icon: SlidersHorizontal, tool: "adjust", href: "/photo?tool=adjust" },
    { label: "Add text", icon: Type, tool: "text", href: "/photo?tool=text" },
    { label: "Frames", icon: Frame, tool: "frame", href: "/photo?tool=frame" },
    { label: "Rotate & flip", icon: RotateCw, tool: "rotate", href: "/photo?tool=rotate" },
  ],
  Video: [
    { label: "Split & trim", icon: Scissors, tool: "edit", href: "/video?tool=edit" },
    { label: "Add music", icon: Music, tool: "music", href: "/video?tool=music" },
    { label: "Text on video", icon: Type, tool: "text", href: "/video?tool=text" },
    { label: "Extract audio", icon: FileAudio, tool: "audio", href: "/video?tool=audio" },
    { label: "Crop & zoom", icon: Crop, tool: "crop", href: "/video?tool=crop" },
    { label: "Speed", icon: Gauge, tool: "speed", href: "/video?tool=speed" },
  ],
  Audio: [
    { label: "Cut audio", icon: Scissors, tool: "edit", href: "/audio?tool=edit" },
    { label: "Remove noise", icon: AudioLines, tool: "effects", href: "/audio?tool=effects" },
    { label: "Voice changer", icon: Mic, tool: "voice", href: "/audio?tool=voice" },
    { label: "Fade in & out", icon: TrendingUp, tool: "fade", href: "/audio?tool=fade" },
    { label: "Speed", icon: Gauge, tool: "speed", href: "/audio?tool=speed" },
    { label: "M4A / WAV", icon: FileAudio, tool: "format", href: "/audio?tool=format" },
  ],
};

export default function StudioPage() {
  const [tab, setTab] = useState<EditorKey>("Photo");

  return (
    <>
      {/* App-style Dark Plum Dashboard Hero */}
      <section className="relative overflow-hidden rounded-b-[2rem] bg-primary-dark py-14 text-blush">
        <div className="pointer-events-none absolute -top-20 -right-20 size-72 rounded-full bg-primary opacity-60 blur-xl" />
        <div className="pointer-events-none absolute top-12 -left-16 size-44 rounded-full bg-accent/15 blur-xl" />

        <div className="relative mx-auto max-w-6xl px-4">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold tracking-wider text-soft uppercase">
              VIP Web Studio
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-soft">
              <ShieldCheck size={14} className="text-accent" />
              On-device processing
            </span>
          </div>

          <h1 className="font-display text-3xl font-bold text-white md:text-5xl">
            What will you create today?
          </h1>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {EDITORS.map(e => (
              <Link
                key={e.key}
                href={e.href}
                className="group flex items-center gap-4 rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur transition hover:-translate-y-0.5 hover:border-accent/60 hover:bg-white/10"
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-accent">
                  <e.icon size={24} />
                </span>
                <div className="flex-1">
                  <p className="font-display text-xl font-bold text-white">{e.title}</p>
                  <p className="text-xs text-soft">{e.text}</p>
                </div>
                <ChevronRight
                  size={18}
                  className="text-soft transition group-hover:translate-x-0.5 group-hover:text-accent"
                />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Social Media Sizes Carousel */}
      <section className="py-12">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold">Social media sizes</h2>
              <p className="text-sm text-muted">
                Pick a preset and crop your photo to the exact pixel dimensions
              </p>
            </div>
            <Link
              href="/sizes"
              className="text-sm font-semibold text-primary hover:underline"
            >
              See all →
            </Link>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-2">
            {FEATURED.map(f => (
              <Link
                key={f.platform.brand + f.size.label}
                href={`/photo?${presetQuery(f.size, f.platform.name)}`}
                className="flex w-44 shrink-0 flex-col gap-2 rounded-2xl border border-line bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary"
              >
                <div className="flex items-center gap-2">
                  <BrandIcon
                    brand={f.platform.brand}
                    color={f.platform.color}
                    size={13}
                    badge
                  />
                  <span className="text-xs font-semibold text-muted">
                    {f.platform.name}
                  </span>
                </div>
                <p className="text-sm font-bold text-ink">{f.size.label}</p>
                <p className="text-xs font-mono text-muted">
                  {f.size.w} × {f.size.h} px
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Quick Tools Shortcuts */}
      <section className="pb-14">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-5">
            <h2 className="font-display text-2xl font-bold">Quick tools</h2>
            <p className="text-sm text-muted">Jump straight into the tool you need</p>
          </div>

          <div className="mb-5 inline-flex gap-1 rounded-2xl border border-line bg-white p-1.5 shadow-sm">
            {(
              [
                { value: "Photo" as const, icon: ImageIcon },
                { value: "Video" as const, icon: Film },
                { value: "Audio" as const, icon: Music },
              ] as const
            ).map(t => {
              const Icon = t.icon;
              const on = tab === t.value;
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setTab(t.value)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                    on ? "bg-primary text-blush shadow" : "text-muted hover:text-primary"
                  }`}
                >
                  <Icon size={16} className={on ? "text-accent" : ""} />
                  <span>{t.value}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {QUICK_TOOLS[tab].map(t => {
              const Icon = t.icon;
              return (
                <Link
                  key={t.label}
                  href={t.href}
                  className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-line bg-white p-5 text-center shadow-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
                >
                  <span className="grid size-11 place-items-center rounded-xl bg-blush text-primary">
                    <Icon size={20} />
                  </span>
                  <span className="text-xs font-semibold text-ink">{t.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="mt-10 flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-dark text-accent">
              <Lock size={18} />
            </span>
            <div>
              <p className="text-sm font-bold text-ink">Private by design</p>
              <p className="text-xs text-muted">
                Every photo, video and audio edit happens directly in your browser. Nothing is uploaded.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
