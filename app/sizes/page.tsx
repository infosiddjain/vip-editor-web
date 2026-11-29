import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import PageHero from "../components/PageHero";
import Section from "../components/Section";
import BrandIcon from "../components/editor/BrandIcon";
import { PLATFORMS, presetQuery, type CropSize } from "../lib/editor/social";

export const metadata: Metadata = {
  title: "Social Media Sizes",
  description: "Exact pixel crop sizes for WhatsApp, Instagram, Facebook, X, LinkedIn, YouTube, Pinterest and TikTok.",
};

function ShapePreview({ size, color }: { size: CropSize; color: string }) {
  const ratio = (size.w ?? 1) / (size.h ?? 1);
  const box = 26;
  const dims =
    ratio >= 1
      ? { width: box, height: Math.max(8, box / ratio) }
      : { width: Math.max(8, box * ratio), height: box };

  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blush">
      <span
        className="rounded-[3px] border-2"
        style={{ width: dims.width, height: dims.height, borderColor: color }}
      />
    </span>
  );
}

export default function SizesPage() {
  return (
    <>
      <PageHero
        kicker="Presets"
        title="Social media sizes"
        text="Exact pixel dimensions for every platform. Pick any preset to open the Photo Editor pre-locked to that size."
      />
      <Section>
        <div className="grid gap-6 md:grid-cols-2">
          {PLATFORMS.map(p => (
            <div
              key={p.brand}
              className="rounded-3xl border border-line bg-white p-5 shadow-sm"
            >
              <div className="mb-3 flex items-center gap-3">
                <BrandIcon brand={p.brand} color={p.color} size={16} badge />
                <h2 className="flex-1 font-display text-xl font-bold">{p.name}</h2>
                <span className="text-xs font-medium text-muted">
                  {p.sizes.length} sizes
                </span>
              </div>
              <div className="divide-y divide-line">
                {p.sizes.map(s => (
                  <Link
                    key={s.label}
                    href={`/photo?${presetQuery(s, p.name)}`}
                    className="flex items-center gap-3 py-3 transition hover:bg-blush/50 rounded-xl px-2 -mx-2"
                  >
                    <ShapePreview size={s} color={p.color} />
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-ink">{s.label}</p>
                      <p className="text-xs text-muted">
                        {s.w} × {s.h} px
                      </p>
                    </div>
                    <ChevronRight size={18} className="text-muted" />
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
