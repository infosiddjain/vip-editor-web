import Link from "next/link";
import { AudioWaveform, ChevronRight, Film, Image as ImageIcon, Ratio, ShieldCheck } from "lucide-react";

const ROWS = [
  { href: "/photo", icon: ImageIcon, title: "Photo Editor", text: "Crop, rotate, 14 filters, text & frames" },
  { href: "/video", icon: Film, title: "Video Editor", text: "Timeline, music, speed, text & export" },
  { href: "/audio", icon: AudioWaveform, title: "Audio Editor", text: "Waveform, effects, voice changer & fades" },
  { href: "/sizes", icon: Ratio, title: "Social Media Sizes", text: "23 presets for 8 platforms" },
];

export default function PhoneMockup() {
  return (
    <div className="mx-auto w-80 rounded-[2.5rem] border-[10px] border-ink bg-blush p-4 shadow-2xl">
      <div className="mx-auto mb-4 h-1.5 w-20 rounded-full bg-ink/20" />
      <div className="mb-4 space-y-1 rounded-2xl bg-primary p-4 text-blush">
        <p className="text-[10px] font-semibold tracking-[0.2em] text-accent">VIP EDITOR</p>
        <p className="font-semibold">Create without limits</p>
        <p className="text-[11px] text-blush/80">Tap any editor to launch in your browser.</p>
      </div>
      <div className="space-y-2.5">
        {ROWS.map(r => (
          <Link
            key={r.title}
            href={r.href}
            className="flex items-center gap-3 rounded-xl border border-line bg-white p-3 transition hover:-translate-y-0.5 hover:border-primary"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-accent">
              <r.icon size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{r.title}</p>
              <p className="truncate text-[11px] text-muted">{r.text}</p>
            </div>
            <ChevronRight size={16} className="shrink-0 text-muted" />
          </Link>
        ))}
      </div>
      <p className="mt-4 flex items-center justify-center gap-1 text-[10px] text-muted">
        <ShieldCheck size={12} className="text-primary" /> Edits stay on your device
      </p>
    </div>
  );
}
