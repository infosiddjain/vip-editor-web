"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import PageHero from "../components/PageHero";
import Section from "../components/Section";
import VideoEditor from "../components/editor/VideoEditor";

function VideoEditorFromParams() {
  const sp = useSearchParams();
  const tool = sp.get("tool") ?? undefined;
  return <VideoEditor initialTool={tool} />;
}

export default function VideoPage() {
  return (
    <>
      <PageHero
        kicker="Video Studio"
        title="Video Editor"
        text="Split, trim and duplicate clips on a visual timeline, add timed text and background music, adjust speed, filters and export."
      />
      <Section>
        <Suspense fallback={<div className="h-96 rounded-3xl bg-studio-bg" />}>
          <VideoEditorFromParams />
        </Suspense>
      </Section>
    </>
  );
}
