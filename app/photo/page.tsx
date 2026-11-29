"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PageHero from "../components/PageHero";
import Section from "../components/Section";
import PhotoEditor from "../components/editor/PhotoEditor";
import type { CropSize } from "../lib/editor/social";

function PhotoEditorFromParams() {
  const sp = useSearchParams();
  const tool = sp.get("tool") ?? undefined;
  const w = Number(sp.get("w"));
  const h = Number(sp.get("h"));
  const label = sp.get("label");

  const initialCrop: (CropSize & { platform?: string }) | undefined =
    w > 0 && h > 0 ? { label: label || `${w}×${h}`, w, h } : undefined;

  return <PhotoEditor initialTool={tool} initialCrop={initialCrop} />;
}

export default function PhotoPage() {
  return (
    <>
      <PageHero
        kicker="Photo Studio"
        title="Photo Editor"
        text="Crop to any social media size, rotate, apply 14 filters, fine-tune 7 adjustments, add draggable text and coloured frames."
      />
      <Section>
        <Suspense fallback={<div className="h-96 rounded-3xl bg-studio-bg" />}>
          <PhotoEditorFromParams />
        </Suspense>
      </Section>
    </>
  );
}
