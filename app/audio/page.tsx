"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PageHero from "../components/PageHero";
import Section from "../components/Section";
import AudioEditor from "../components/editor/AudioEditor";

function AudioEditorFromParams() {
  const sp = useSearchParams();
  const tool = sp.get("tool") ?? undefined;
  return <AudioEditor initialTool={tool} />;
}

export default function AudioPage() {
  return (
    <>
      <PageHero
        kicker="Audio Studio"
        title="Audio Editor"
        text="Cut and rearrange audio on a waveform timeline, remove noise, normalize, change voice pitch, fade, reverse and export."
      />
      <Section>
        <Suspense fallback={<div className="h-96 rounded-3xl bg-studio-bg" />}>
          <AudioEditorFromParams />
        </Suspense>
      </Section>
    </>
  );
}
