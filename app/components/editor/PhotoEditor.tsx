"use client";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Check,
  Crop,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  Frame,
  RectangleHorizontal,
  RectangleVertical,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Smartphone,
  Square,
  Type,
  WandSparkles,
  X,
} from "lucide-react";
import Toast, { type ToastData } from "../Toast";
import {
  PHOTO_FILTERS,
  applyColorMatrixToImageData,
  brightness as mBrightness,
  concatColorMatrices,
  contrast as mContrast,
  hueRotate as mHueRotate,
  saturate as mSaturate,
  temperature as mTemperature,
  tint as mTint,
  type PhotoFilter,
} from "../../lib/editor/colorMatrix";
import { BASIC_SIZES, PLATFORMS, type CropSize } from "../../lib/editor/social";
import { drawTextLayersOnCanvas, newTextLayer, type TextLayer } from "../../lib/editor/textModel";
import { pct, titleCase } from "../../lib/editor/timeline";
import useEdits from "../../lib/editor/useEdits";
import BrandIcon from "./BrandIcon";
import {
  ColorSwatches,
  StudioChip,
  StudioChipGroup,
  StudioShell,
  StudioSliderRow,
  type StudioOption,
  type StudioTool,
} from "./StudioPrimitives";
import TextLayerOverlay from "./TextLayerOverlay";
import TextPanel from "./TextPanel";

const TOOLS: StudioTool[] = [
  { key: "crop", label: "Crop", icon: Crop, hint: "Cut to a shape or an exact social media size" },
  { key: "rotate", label: "Rotate", icon: RotateCw, hint: "Turn the photo 90° or mirror it" },
  { key: "filters", label: "Filters", icon: WandSparkles, hint: "One-tap colour looks" },
  { key: "adjust", label: "Adjust", icon: SlidersHorizontal, hint: "Fine-tune light, colour and blur" },
  { key: "text", label: "Text", icon: Type, hint: "Add styled text and drag it into place" },
  { key: "frame", label: "Frame", icon: Frame, hint: "Add a coloured border around the photo" },
];

const BASIC_ICONS: Record<string, typeof Crop> = {
  crop: Crop,
  square: Square,
  "rectangle-vertical": RectangleVertical,
  "rectangle-horizontal": RectangleHorizontal,
  smartphone: Smartphone,
};

const FILTER_OPTIONS: StudioOption<PhotoFilter>[] = (
  Object.keys(PHOTO_FILTERS) as PhotoFilter[]
).map(k => ({ value: k, label: titleCase(k) }));

const INITIAL = {
  rotate: 0,
  flipX: false,
  flipY: false,
  filter: "none" as PhotoFilter,
  brightness: 1,
  contrast: 1,
  saturation: 1,
  warmth: 0,
  tint: 0,
  hue: 0,
  blur: 0,
  texts: [] as TextLayer[],
  frame: 0,
  frameColor: "#FFFFFF",
};

type CropBox = {
  x: number; // normalized 0..1 of displayed rotated canvas
  y: number;
  w: number;
  h: number;
  target?: CropSize & { platform?: string };
};

const signed = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}`;

function computeCropBox(
  size: CropSize,
  previewW: number,
  previewH: number,
  platform?: string,
): CropBox {
  const targetRatio = size.w && size.h ? size.w / size.h : null;
  if (!targetRatio) {
    return { x: 0.1, y: 0.1, w: 0.8, h: 0.8, target: { ...size, platform } };
  }
  let boxWpx = previewW * 0.88;
  let boxHpx = boxWpx / targetRatio;
  if (boxHpx > previewH * 0.88) {
    boxHpx = previewH * 0.88;
    boxWpx = boxHpx * targetRatio;
  }
  const nw = boxWpx / previewW;
  const nh = boxHpx / previewH;
  return {
    x: (1 - nw) / 2,
    y: (1 - nh) / 2,
    w: nw,
    h: nh,
    target: { ...size, platform },
  };
}

export default function PhotoEditor({
  initialTool,
  initialCrop,
}: {
  initialTool?: string;
  initialCrop?: CropSize & { platform?: string };
}) {
  const filterSvgId = useId().replace(/:/g, "");
  const [src, setSrc] = useState("/demo.svg");
  const [natural, setNatural] = useState({ w: 800, h: 600 });
  const [tool, setTool] = useState(
    initialCrop
      ? "crop"
      : TOOLS.some(t => t.key === initialTool)
        ? initialTool!
        : "filters",
  );
  const [selectedTextId, setSelectedTextId] = useState<string>();
  const [compare, setCompare] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [cropBox, setCropBox] = useState<CropBox | null>(() =>
    initialCrop ? computeCropBox(initialCrop, 444, 333, initialCrop.platform) : null,
  );

  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ w: 460, h: 380 });

  const { edits: e, update, undo, redo, reset, load, canUndo, canRedo } = useEdits(INITIAL);

  // Track stage dimensions for exact responsive aspect fitting
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 40 && r.height > 40) {
        setStageSize({ w: r.width - 16, h: r.height - 16 });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load natural dimensions whenever src changes
  useEffect(() => {
    const img = new Image();
    img.src = src;
    img.onload = () => {
      setNatural({ w: img.naturalWidth || 800, h: img.naturalHeight || 600 });
    };
  }, [src]);

  const odd = e.rotate % 2 === 1;
  const viewRatio = odd ? natural.h / natural.w : natural.w / natural.h;
  const previewW = Math.max(120, Math.min(stageSize.w, stageSize.h * viewRatio));
  const previewH = Math.max(120, previewW / viewRatio);

  const startCrop = useCallback(
    (size: CropSize, platform?: string) => {
      setCropBox(computeCropBox(size, previewW, previewH, platform));
    },
    [previewH, previewW],
  );

  const applyCrop = async () => {
    if (!cropBox) return;
    const img = new Image();
    img.src = src;
    await img.decode();

    // First bake current rotation & flip into an upright canvas
    const uw = odd ? img.naturalHeight : img.naturalWidth;
    const uh = odd ? img.naturalWidth : img.naturalHeight;
    const upright = document.createElement("canvas");
    upright.width = uw;
    upright.height = uh;
    const uctx = upright.getContext("2d")!;
    uctx.translate(uw / 2, uh / 2);
    uctx.rotate((e.rotate * Math.PI) / 2);
    uctx.scale(e.flipX ? -1 : 1, e.flipY ? -1 : 1);
    uctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

    const sx = Math.round(cropBox.x * uw);
    const sy = Math.round(cropBox.y * uh);
    const sw = Math.max(2, Math.round(cropBox.w * uw));
    const sh = Math.max(2, Math.round(cropBox.h * uh));

    const outW = cropBox.target?.w ?? sw;
    const outH = cropBox.target?.h ?? sh;
    const out = document.createElement("canvas");
    out.width = outW;
    out.height = outH;
    const octx = out.getContext("2d")!;
    octx.drawImage(upright, sx, sy, sw, sh, 0, 0, outW, outH);

    const nextUrl = out.toDataURL("image/png");
    setSrc(nextUrl);
    update({ rotate: 0, flipX: false, flipY: false });
    setCropBox(null);
    setToast({
      type: "success",
      message: cropBox.target?.w
        ? `Cropped to ${outW} × ${outH} px.`
        : `Cropped to ${outW} × ${outH} px.`,
    });
  };

  const matrix = useMemo(
    () =>
      concatColorMatrices(
        PHOTO_FILTERS[e.filter](),
        mBrightness(e.brightness),
        mContrast(e.contrast),
        mSaturate(e.saturation),
        mTemperature(e.warmth),
        mTint(e.tint),
        mHueRotate(e.hue),
      ),
    [e.brightness, e.contrast, e.filter, e.hue, e.saturation, e.tint, e.warmth],
  );

  const openFile = (file: File) => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    load();
    setSelectedTextId(undefined);
    setCropBox(null);
  };

  // Text helpers
  const selectedText = e.texts.find(t => t.id === selectedTextId);
  const setTexts = (texts: TextLayer[]) => update({ texts });
  const changeText = (id: string, patch: Partial<TextLayer>) =>
    setTexts(e.texts.map(t => (t.id === id ? { ...t, ...patch } : t)));
  const addText = (layer: TextLayer = newTextLayer()) => {
    setTexts([...e.texts, layer]);
    setSelectedTextId(layer.id);
  };
  const selectText = (id?: string) => {
    setSelectedTextId(id);
    if (id) setTool("text");
  };

  const save = async () => {
    setSaving(true);
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      const nw = img.naturalWidth || 1080;
      const nh = img.naturalHeight || 1080;
      const w = odd ? nh : nw;
      const h = odd ? nw : nh;

      // 1. Draw rotated/flipped image with optional blur
      const base = document.createElement("canvas");
      base.width = w;
      base.height = h;
      const bctx = base.getContext("2d")!;
      if (e.blur > 0) {
        bctx.filter = `blur(${(e.blur * Math.max(w, h)) / 600}px)`;
      }
      bctx.translate(w / 2, h / 2);
      bctx.rotate((e.rotate * Math.PI) / 2);
      bctx.scale(e.flipX ? -1 : 1, e.flipY ? -1 : 1);
      bctx.drawImage(img, -nw / 2, -nh / 2);

      // 2. Apply exact 4x5 color matrix pixel-by-pixel for full browser fidelity
      const imageData = bctx.getImageData(0, 0, w, h);
      applyColorMatrixToImageData(imageData.data, matrix);
      bctx.putImageData(imageData, 0, 0);

      // 3. Draw frame border scaled to output size
      const scaleFactor = w / Math.max(previewW, 1);
      if (e.frame > 0) {
        const bw = e.frame * scaleFactor;
        bctx.strokeStyle = e.frameColor;
        bctx.lineWidth = bw * 2;
        bctx.strokeRect(0, 0, w, h);
      }

      // 4. Draw text layers
      drawTextLayersOnCanvas(bctx, e.texts, w, h);

      const blob = await new Promise<Blob | null>(resolve =>
        base.toBlob(resolve, "image/jpeg", 0.94),
      );
      if (blob) {
        const url = URL.createObjectURL(blob);
        Object.assign(document.createElement("a"), {
          href: url,
          download: "vip-editor-photo.jpg",
        }).click();
        setToast({ type: "success", message: "Photo saved to your downloads." });
      }
    } catch {
      setToast({ type: "error", message: "Could not export this photo." });
    } finally {
      setSaving(false);
    }
  };

  // Crop drag interaction
  const dragCrop = (
    ev: React.PointerEvent<HTMLDivElement>,
    mode: "move" | "se",
  ) => {
    if (!cropBox) return;
    ev.stopPropagation();
    const startX = ev.clientX;
    const startY = ev.clientY;
    const orig = { ...cropBox };
    const ratio =
      cropBox.target?.w && cropBox.target?.h
        ? cropBox.target.w / cropBox.target.h
        : null;

    const onMove = (me: PointerEvent) => {
      const dx = (me.clientX - startX) / previewW;
      const dy = (me.clientY - startY) / previewH;
      if (mode === "move") {
        setCropBox({
          ...orig,
          x: Math.min(Math.max(0, orig.x + dx), 1 - orig.w),
          y: Math.min(Math.max(0, orig.y + dy), 1 - orig.h),
        });
      } else if (ratio) {
        const newWpx = Math.max(40, Math.min((orig.w + dx) * previewW, (1 - orig.x) * previewW));
        const newHpx = newWpx / ratio;
        if (orig.y * previewH + newHpx <= previewH) {
          setCropBox({
            ...orig,
            w: newWpx / previewW,
            h: newHpx / previewH,
          });
        }
      } else {
        setCropBox({
          ...orig,
          w: Math.min(Math.max(0.12, orig.w + dx), 1 - orig.x),
          h: Math.min(Math.max(0.12, orig.h + dy), 1 - orig.y),
        });
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const panels: Record<string, React.ReactNode> = {
    crop: (
      <div className="space-y-4">
        <p className="text-xs text-soft">
          Pick a size — the cropped photo comes out at exact pixel dimensions.
        </p>

        {cropBox && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/50 bg-studio-alt p-3">
            <div className="text-xs">
              <p className="font-semibold text-white">
                {cropBox.target?.platform
                  ? `${cropBox.target.platform} · ${cropBox.target.label}`
                  : cropBox.target?.label ?? "Crop"}
              </p>
              <p className="text-soft">
                {cropBox.target?.w
                  ? `Output: ${cropBox.target.w} × ${cropBox.target.h} px`
                  : "Drag box or corner handle"}
              </p>
            </div>
            <div className="flex gap-2">
              <StudioChip label="Cancel" icon={X} onClick={() => setCropBox(null)} />
              <button
                type="button"
                onClick={applyCrop}
                className="inline-flex items-center gap-1 rounded-full bg-accent px-3.5 py-1.5 text-xs font-bold text-ink"
              >
                <Check size={14} /> Apply
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {BASIC_SIZES.map(s => (
            <StudioChip
              key={s.label}
              label={s.label}
              icon={BASIC_ICONS[s.icon]}
              hint={s.w ? `${s.w} × ${s.h} px` : "Crop to any shape"}
              active={cropBox?.target?.label === s.label && !cropBox?.target?.platform}
              onClick={() => startCrop(s)}
            />
          ))}
        </div>

        <div className="space-y-3">
          {PLATFORMS.map(p => (
            <div key={p.brand} className="space-y-1.5">
              <div className="flex items-center gap-2">
                <BrandIcon brand={p.brand} color={p.color} size={11} badge />
                <span className="text-xs font-semibold text-blush">{p.name}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {p.sizes.map(s => (
                  <StudioChip
                    key={s.label}
                    label={`${s.label} (${s.w}×${s.h})`}
                    active={
                      cropBox?.target?.platform === p.name &&
                      cropBox?.target?.label === s.label
                    }
                    onClick={() => startCrop(s, p.name)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    rotate: (
      <div className="flex flex-wrap gap-2">
        <StudioChip
          label="Left"
          icon={RotateCcw}
          hint="Turn 90° to the left"
          onClick={() => update({ rotate: (e.rotate + 3) % 4 })}
        />
        <StudioChip
          label="Right"
          icon={RotateCw}
          hint="Turn 90° to the right"
          onClick={() => update({ rotate: (e.rotate + 1) % 4 })}
        />
        <StudioChip
          label="Flip H"
          icon={FlipHorizontal2}
          hint="Mirror left to right"
          active={e.flipX}
          onClick={() => update({ flipX: !e.flipX })}
        />
        <StudioChip
          label="Flip V"
          icon={FlipVertical2}
          hint="Mirror top to bottom"
          active={e.flipY}
          onClick={() => update({ flipY: !e.flipY })}
        />
      </div>
    ),
    filters: (
      <div className="space-y-3">
        <StudioChipGroup
          options={FILTER_OPTIONS}
          value={e.filter}
          onChange={filter => update({ filter })}
        />
        <p className="text-xs text-soft">
          Tip: press and hold on the photo (or hold Compare) to compare with the original.
        </p>
      </div>
    ),
    adjust: (
      <div className="space-y-3">
        <StudioSliderRow
          label="Brightness"
          value={e.brightness}
          min={0.5}
          max={1.5}
          step={0.01}
          format={pct}
          onChange={brightness => update({ brightness })}
        />
        <StudioSliderRow
          label="Contrast"
          value={e.contrast}
          min={0.5}
          max={1.5}
          step={0.01}
          format={pct}
          onChange={contrast => update({ contrast })}
        />
        <StudioSliderRow
          label="Saturation"
          value={e.saturation}
          min={0}
          max={2}
          step={0.01}
          format={pct}
          onChange={saturation => update({ saturation })}
        />
        <StudioSliderRow
          label="Warmth"
          value={e.warmth}
          min={-0.3}
          max={0.3}
          step={0.01}
          format={signed}
          onChange={warmth => update({ warmth })}
        />
        <StudioSliderRow
          label="Tint"
          value={e.tint}
          min={-0.3}
          max={0.3}
          step={0.01}
          format={signed}
          onChange={tint => update({ tint })}
        />
        <StudioSliderRow
          label="Hue"
          value={e.hue}
          min={-Math.PI}
          max={Math.PI}
          step={0.02}
          format={v => `${Math.round((v * 180) / Math.PI)}°`}
          onChange={hue => update({ hue })}
        />
        <StudioSliderRow
          label="Blur"
          value={e.blur}
          min={0}
          max={20}
          step={1}
          format={v => `${v}`}
          onChange={blur => update({ blur })}
        />
      </div>
    ),
    text: (
      <TextPanel
        layers={e.texts}
        selected={selectedText}
        onSelect={setSelectedTextId}
        onAdd={() => addText()}
        onDuplicate={() =>
          selectedText &&
          addText({
            ...selectedText,
            id: `${Date.now()}`,
            x: Math.min(0.85, selectedText.x + 0.05),
            y: Math.min(0.85, selectedText.y + 0.05),
          })
        }
        onDelete={() => {
          setTexts(e.texts.filter(t => t.id !== selectedTextId));
          setSelectedTextId(undefined);
        }}
        onChange={patch => selectedTextId && changeText(selectedTextId, patch)}
      />
    ),
    frame: (
      <div className="space-y-4">
        <StudioSliderRow
          label="Border width"
          value={e.frame}
          min={0}
          max={40}
          step={1}
          format={v => `${v} px`}
          onChange={frame => update({ frame })}
        />
        <div>
          <p className="mb-2 text-xs font-semibold text-blush">Frame colour</p>
          <ColorSwatches
            value={e.frameColor}
            onChange={frameColor => update({ frameColor })}
          />
        </div>
      </div>
    ),
  };

  return (
    <>
      {/* SVG filter definition for exact real-time ColorMatrix preview */}
      <svg className="absolute h-0 w-0 overflow-hidden" aria-hidden="true">
        <defs>
          <filter id={filterSvgId} colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values={matrix.join(" ")} />
          </filter>
        </defs>
      </svg>

      <StudioShell
        title="Photo"
        saveLabel="Save"
        hasMedia
        fileAccept="image/*"
        pickLabel="Upload photo"
        onPickFile={openFile}
        tools={TOOLS}
        activeTool={tool}
        onToolChange={k => {
          setTool(k);
          if (k !== "crop") setCropBox(null);
        }}
        panel={panels[tool]}
        onSave={save}
        onReset={() => {
          reset();
          setCropBox(null);
          setSelectedTextId(undefined);
        }}
        onUndo={undo}
        onRedo={redo}
        canUndo={canUndo}
        canRedo={canRedo}
        saving={saving}
        preview={
          <div
            ref={stageRef}
            className="relative flex h-full w-full items-center justify-center"
            onClick={() => setSelectedTextId(undefined)}
          >
            {/* Hold-to-compare quick button */}
            <button
              type="button"
              onPointerDown={() => setCompare(true)}
              onPointerUp={() => setCompare(false)}
              onPointerLeave={() => setCompare(false)}
              className="absolute top-2 right-2 z-20 inline-flex items-center gap-1.5 rounded-full border border-studio-border bg-studio-surface/90 px-3 py-1 text-[11px] font-semibold text-blush backdrop-blur hover:border-accent"
            >
              <Eye size={13} className="text-accent" />
              <span>Hold to compare</span>
            </button>

            {compare && (
              <span className="absolute top-2 left-1/2 z-20 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white shadow">
                Original
              </span>
            )}

            <div
              onPointerDown={() => {
                if (!cropBox) setCompare(true);
              }}
              onPointerUp={() => setCompare(false)}
              onPointerLeave={() => setCompare(false)}
              style={{ width: previewW, height: previewH }}
              className="relative overflow-hidden rounded-lg bg-black shadow-2xl"
            >
              <div
                style={{
                  width: odd ? previewH : previewW,
                  height: odd ? previewW : previewH,
                  position: "absolute",
                  left: "50%",
                  top: "50%",
                  transform: `translate(-50%, -50%) rotate(${e.rotate * 90}deg) scale(${
                    e.flipX ? -1 : 1
                  }, ${e.flipY ? -1 : 1})`,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt="Photo preview"
                  draggable={false}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    filter: compare
                      ? "none"
                      : `url(#${filterSvgId})${e.blur > 0 ? ` blur(${e.blur}px)` : ""}`,
                  }}
                />
              </div>

              {!compare && e.frame > 0 && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    borderWidth: e.frame,
                    borderStyle: "solid",
                    borderColor: e.frameColor,
                  }}
                />
              )}

              {!compare &&
                e.texts.map(t => (
                  <TextLayerOverlay
                    key={t.id}
                    layer={t}
                    width={previewW}
                    height={previewH}
                    selected={t.id === selectedTextId}
                    onSelect={() => selectText(t.id)}
                    onMove={(x, y) => changeText(t.id, { x, y })}
                  />
                ))}

              {cropBox && (
                <div className="absolute inset-0 z-30 bg-black/45">
                  <div
                    onPointerDown={ev => dragCrop(ev, "move")}
                    style={{
                      left: `${cropBox.x * 100}%`,
                      top: `${cropBox.y * 100}%`,
                      width: `${cropBox.w * 100}%`,
                      height: `${cropBox.h * 100}%`,
                    }}
                    className="absolute cursor-move border-2 border-accent shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                  >
                    <div
                      onPointerDown={ev => dragCrop(ev, "se")}
                      className="absolute -right-2 -bottom-2 size-4 cursor-nwse-resize rounded-full border-2 border-ink bg-accent"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        }
      />

      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
