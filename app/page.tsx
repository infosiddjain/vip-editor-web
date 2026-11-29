import {
  ArrowRight,
  AudioWaveform,
  Download,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Ratio,
  ShieldCheck,
  Smartphone,
  WandSparkles,
  Zap,
} from "lucide-react";
import Button from "./components/Button";
import FeatureCard from "./components/FeatureCard";
import PhoneMockup from "./components/PhoneMockup";
import Section from "./components/Section";
import StudioDemo from "./components/StudioDemo";

const EDITORS = [
  {
    icon: ImageIcon,
    title: "Photo Editor",
    text: "Perfect every shot with precise, professional tools.",
    href: "/photo",
    cta: "Open Photo Editor",
    points: [
      "Free crop & 23 social media sizes",
      "Rotate, flip, compare & 50-step undo/redo",
      "14 colour-matrix filters & 7 fine adjustments",
      "Draggable multi-layer text (7 fonts) & frames",
    ],
  },
  {
    icon: Film,
    title: "Video Editor",
    text: "Shape clips into stories on a multi-track timeline.",
    href: "/video",
    cta: "Open Video Editor",
    points: [
      "Timeline with split, trim, delete & duplicate",
      "Aspect crop, zoom, rotate, mirror & frame grab",
      "Timed text layers, music mixing & extract audio",
      "Speed (0.5x–2x), 9 filters, fades & HD export",
    ],
  },
  {
    icon: AudioWaveform,
    title: "Audio Editor",
    text: "Clean up and style any recording or song.",
    href: "/audio",
    cta: "Open Audio Editor",
    points: [
      "Waveform timeline with split, trim & duplicate",
      "Noise removal, normalize, bass, treble, echo & radio",
      "5-mode voice changer (pitch shift without speed)",
      "Fade in/out, reverse, speed & M4A / WAV export",
    ],
  },
  {
    icon: Ratio,
    title: "Social Media Sizes",
    text: "Exact pixel crops ready for every major platform.",
    href: "/sizes",
    cta: "Browse all 23 sizes",
    points: [
      "WhatsApp, Instagram, Facebook & X (Twitter)",
      "LinkedIn, YouTube, Pinterest & TikTok presets",
      "Profile photos, stories, reels, banners & pins",
      "1-click launch straight into locked photo crop",
    ],
  },
];

const STEPS = [
  { icon: FolderOpen, title: "Pick your media", text: "Open any photo, video or audio file directly in your browser or phone." },
  { icon: WandSparkles, title: "Edit with ease", text: "Use clear tools with instant previews — no learning curve." },
  { icon: Download, title: "Save privately", text: "Export in high quality straight to your device — nothing is ever uploaded." },
];

const PERKS = [
  { icon: ShieldCheck, label: "Private by design" },
  { icon: Zap, label: "Fast on-device processing" },
  { icon: Smartphone, label: "Web, Android & iOS" },
];

export default function Home() {
  return (
    <>
      <section className="overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 lg:grid-cols-2">
          <div>
            <p className="mb-4 inline-block rounded-full bg-accent/15 px-4 py-1 text-sm font-semibold text-primary">
              Photo · Video · Audio · Social Sizes
            </p>
            <h1 className="font-display text-5xl leading-tight font-bold md:text-6xl">
              One studio for <span className="text-primary">every</span>{" "}
              <span className="text-accent">story</span>
            </h1>
            <p className="mt-6 max-w-lg text-lg text-muted">
              Every single tool from the VIP Editor app — Photo, Video, Audio editors and all 23 Social Media Sizes — now runs right here on the web, 100% privately in your browser.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Button href="/studio">
                Open Web Studio <ArrowRight size={18} />
              </Button>
              <Button href="#demo" variant="outline">
                Try live editors
              </Button>
            </div>
            <ul className="mt-10 flex flex-wrap gap-6 text-sm text-muted">
              {PERKS.map(p => (
                <li key={p.label} className="flex items-center gap-2">
                  <p.icon size={18} className="text-primary" /> {p.label}
                </li>
              ))}
            </ul>
          </div>
          <PhoneMockup />
        </div>
      </section>

      <Section
        id="features"
        kicker="Features"
        title="Four studios. Every app feature on the web."
        text="Everything you get in the mobile app — polish photos, cut multi-track videos, style audio and crop for every social platform."
      >
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {EDITORS.map(e => (
            <FeatureCard key={e.title} {...e} />
          ))}
        </div>
      </Section>

      <Section
        id="demo"
        kicker="Live studio"
        title="Use all editors right here"
        text="Switch between the Photo Editor, Video Editor, Audio Editor and Social Media Sizes — everything processes locally on your device."
      >
        <StudioDemo />
      </Section>

      <Section dark kicker="How it works" title="From idea to finished in three steps">
        <div className="grid gap-8 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <div key={s.title} className="text-center">
              <span className="mx-auto mb-4 grid size-16 place-items-center rounded-2xl bg-accent text-ink">
                <s.icon size={28} />
              </span>
              <p className="text-sm text-accent">Step {i + 1}</p>
              <h3 className="font-display text-xl font-bold">{s.title}</h3>
              <p className="mt-2 text-blush/80">{s.text}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section>
        <div className="rounded-3xl bg-ink px-6 py-14 text-center text-blush">
          <h2 className="font-display text-3xl font-bold md:text-4xl">Ready to create?</h2>
          <p className="mx-auto mt-3 max-w-xl text-blush/70">
            Start editing immediately in VIP Web Studio, or reach out for Android &amp; iOS early access.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Button href="/studio" variant="accent">
              Launch Web Studio
            </Button>
            <Button href="/contact" variant="outline">
              Get mobile early access
            </Button>
          </div>
        </div>
      </Section>
    </>
  );
}
