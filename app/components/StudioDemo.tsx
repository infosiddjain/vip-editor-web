"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, AudioWaveform, Film, Image as ImageIcon, Ratio } from "lucide-react";
import AudioEditor from "./editor/AudioEditor";
import BrandIcon from "./editor/BrandIcon";
import PhotoEditor from "./editor/PhotoEditor";
import VideoEditor from "./editor/VideoEditor";
import { PLATFORMS, presetQuery, type CropSize } from "../lib/editor/social";

type Tab = "photo" | "video" | "audio" | "sizes";

const TABS: { key: Tab; label: string; icon: typeof ImageIcon; href: string }[] = [
  { key: "photo", label: "Photo Editor", icon: ImageIcon, href: "/photo" },
  { key: "video", label: "Video Editor", icon: Film, href: "/video" },
  { key: "audio", label: "Audio Editor", icon: AudioWaveform, href: "/audio" },
  { key: "sizes", label: "Social Sizes", icon: Ratio, href: "/sizes" },
];

export default function StudioDemo() {
  const [tab, setTab] = useState<Tab>("photo");
  const [selectedPreset, setSelectedPreset] = useState<
    (CropSize & { platform?: string }) | undefined
  >(undefined);

  const active = TABS.find(t => t.key === tab)!;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-line bg-white p-1.5 shadow-sm">
          {TABS.map(t => {
            const Icon = t.icon;
            const on = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  on
                    ? "bg-primary text-blush shadow"
                    : "text-muted hover:text-primary"
                }`}
              >
                <Icon size={16} className={on ? "text-accent" : ""} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <Link
          href={active.href}
          className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-primary shadow-sm transition hover:border-primary"
        >
          <span>Open full page</span>
          <ArrowUpRight size={14} />
        </Link>
      </div>

      {tab === "photo" && (
        <PhotoEditor
          key={selectedPreset ? `${selectedPreset.platform ?? ""}-${selectedPreset.label}` : "default"}
          initialCrop={selectedPreset}
        />
      )}
      {tab === "video" && <VideoEditor />}
      {tab === "audio" && <AudioEditor />}
      {tab === "sizes" && (
        <div className="grid gap-4 rounded-3xl border border-line bg-white p-6 shadow-xl sm:grid-cols-2 lg:grid-cols-4">
          {PLATFORMS.map(p => (
            <div
              key={p.brand}
              className="rounded-2xl border border-line bg-blush/35 p-4"
            >
              <div className="mb-3 flex items-center gap-2.5">
                <BrandIcon brand={p.brand} color={p.color} size={14} badge />
                <span className="font-display text-base font-bold text-ink">
                  {p.name}
                </span>
              </div>
              <div className="space-y-1.5">
                {p.sizes.map(s => (
                  <div key={s.label} className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPreset({ ...s, platform: p.name });
                        setTab("photo");
                      }}
                      className="flex flex-1 items-center justify-between rounded-xl border border-line bg-white px-3 py-2 text-left text-xs transition hover:border-primary"
                    >
                      <span className="font-semibold text-ink">{s.label}</span>
                      <span className="font-mono text-muted">
                        {s.w}×{s.h}
                      </span>
                    </button>
                    <Link
                      href={`/photo?${presetQuery(s, p.name)}`}
                      title={`Open ${p.name} ${s.label} in Photo Editor`}
                      className="grid size-8 shrink-0 place-items-center rounded-xl border border-line bg-white text-primary hover:border-primary"
                    >
                      <ArrowUpRight size={14} />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
