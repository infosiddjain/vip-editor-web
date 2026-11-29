"use client";
import { useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  CaseUpper,
  Clock,
  Copy,
  Palette,
  Plus,
  Sparkles,
  Sun,
  Trash2,
  Type,
} from "lucide-react";
import { pct } from "../../lib/editor/timeline";
import { TEXT_FONTS, fontMeta, type TextLayer } from "../../lib/editor/textModel";
import { ColorSwatches, StudioChip, StudioSliderRow, TrimControls } from "./StudioPrimitives";

type Section = "font" | "color" | "style" | "layout" | "timing";

export default function TextPanel({
  layers,
  selected: t,
  onSelect,
  onAdd,
  onDuplicate,
  onDelete,
  onChange,
  duration,
}: {
  layers: TextLayer[];
  selected?: TextLayer;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onChange: (patch: Partial<TextLayer>) => void;
  duration?: number;
}) {
  const [section, setSection] = useState<Section>("font");

  const sections: { value: Section; label: string; icon: typeof Type }[] = [
    { value: "font", label: "Font", icon: Type },
    { value: "color", label: "Colour", icon: Palette },
    { value: "style", label: "Style", icon: Sparkles },
    { value: "layout", label: "Layout", icon: AlignCenter },
    ...(duration ? [{ value: "timing" as const, label: "Time", icon: Clock }] : []),
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <StudioChip label="Add text" icon={Plus} onClick={onAdd} />
        {layers.map((l, i) => (
          <StudioChip
            key={l.id}
            label={l.text.trim().slice(0, 12) || `Text ${i + 1}`}
            active={l.id === t?.id}
            onClick={() => onSelect(l.id)}
          />
        ))}
        {t && (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              title="Duplicate text"
              onClick={onDuplicate}
              className="grid size-8 place-items-center rounded-lg border border-studio-border bg-studio-alt text-soft hover:border-accent hover:text-white"
            >
              <Copy size={14} />
            </button>
            <button
              type="button"
              title="Delete text"
              onClick={onDelete}
              className="grid size-8 place-items-center rounded-lg border border-studio-border bg-studio-alt text-soft hover:border-red-400 hover:text-red-300"
            >
              <Trash2 size={14} />
            </button>
          </div>
        )}
      </div>

      {!t ? (
        <p className="text-xs leading-relaxed text-soft">
          Tap &ldquo;Add text&rdquo; to place a caption. Drag any text directly on the preview to position it.
        </p>
      ) : (
        <>
          <textarea
            rows={2}
            value={t.text}
            onChange={e => onChange({ text: e.target.value })}
            placeholder="Type your text"
            className="w-full rounded-xl border border-studio-border bg-studio-alt px-3 py-2 text-sm text-white placeholder:text-soft/60 focus:border-accent focus:outline-none"
          />

          <div className="flex gap-1 rounded-xl bg-studio-bg p-1">
            {sections.map(s => {
              const Icon = s.icon;
              const on = section === s.value;
              return (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setSection(s.value)}
                  className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                    on ? "bg-primary text-blush" : "text-soft hover:text-white"
                  }`}
                >
                  <Icon size={13} />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>

          {section === "font" && (
            <div className="flex flex-wrap gap-2">
              {TEXT_FONTS.map(f => {
                const on = t.font === f.value;
                const meta = fontMeta(f.value);
                return (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => onChange({ font: f.value })}
                    className={`flex w-[74px] flex-col items-center justify-center rounded-xl border py-2 transition ${
                      on
                        ? "border-accent bg-primary text-white"
                        : "border-studio-border bg-studio-alt text-blush hover:border-accent/60"
                    }`}
                  >
                    <span
                      className="text-xl leading-tight"
                      style={{ fontFamily: meta.family, fontWeight: meta.weight }}
                    >
                      Aa
                    </span>
                    <span className="mt-0.5 text-[10px] text-soft">{f.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {section === "color" && (
            <div className="space-y-3">
              <div>
                <p className="mb-1.5 text-xs font-semibold text-blush">Text colour</p>
                <ColorSwatches value={t.color} onChange={color => onChange({ color })} />
              </div>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-blush">Background</p>
                <div className="flex gap-2">
                  <StudioChip label="None" active={t.bg === "none"} onClick={() => onChange({ bg: "none" })} />
                  <StudioChip label="Solid" active={t.bg === "solid"} onClick={() => onChange({ bg: "solid" })} />
                  <StudioChip label="Soft" active={t.bg === "soft"} onClick={() => onChange({ bg: "soft" })} />
                </div>
              </div>
              {t.bg !== "none" && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold text-blush">Background colour</p>
                  <ColorSwatches value={t.bgColor} onChange={bgColor => onChange({ bgColor })} />
                </div>
              )}
            </div>
          )}

          {section === "style" && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <StudioChip label="Shadow" icon={Sun} active={t.shadow} onClick={() => onChange({ shadow: !t.shadow })} />
                <StudioChip label="CAPS" icon={CaseUpper} active={t.upper} onClick={() => onChange({ upper: !t.upper })} />
              </div>
              <StudioSliderRow
                label="Opacity"
                value={t.opacity}
                min={0.2}
                max={1}
                step={0.05}
                format={pct}
                onChange={opacity => onChange({ opacity })}
              />
              <StudioSliderRow
                label="Letter spacing"
                value={t.spacing}
                min={0}
                max={12}
                step={0.5}
                format={v => `${v}`}
                onChange={spacing => onChange({ spacing })}
              />
            </div>
          )}

          {section === "layout" && (
            <div className="space-y-3">
              <div className="flex gap-1 rounded-xl bg-studio-bg p-1">
                {[
                  { value: "left" as const, icon: AlignLeft },
                  { value: "center" as const, icon: AlignCenter },
                  { value: "right" as const, icon: AlignRight },
                ].map(a => {
                  const Icon = a.icon;
                  return (
                    <button
                      key={a.value}
                      type="button"
                      onClick={() => onChange({ align: a.value })}
                      className={`grid flex-1 place-items-center rounded-lg py-1.5 transition ${
                        t.align === a.value ? "bg-primary text-accent" : "text-soft hover:text-white"
                      }`}
                    >
                      <Icon size={16} />
                    </button>
                  );
                })}
              </div>
              <StudioSliderRow
                label="Size"
                value={t.size}
                min={12}
                max={96}
                step={1}
                format={v => `${v}`}
                onChange={size => onChange({ size })}
              />
              <StudioSliderRow
                label="Angle"
                value={t.angle}
                min={-45}
                max={45}
                step={1}
                format={v => `${v}°`}
                onChange={angle => onChange({ angle })}
              />
            </div>
          )}

          {section === "timing" && duration && (
            <div className="space-y-2">
              <p className="text-xs text-soft">Choose when this text appears in the video.</p>
              <TrimControls
                start={t.start ?? 0}
                end={t.end ?? duration}
                duration={duration}
                onChange={(start, end) => onChange({ start, end })}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
