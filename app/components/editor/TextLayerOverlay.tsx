"use client";
import { useEffect, useRef, useState } from "react";
import { fontMeta, type TextLayer } from "../../lib/editor/textModel";

const REFERENCE_WIDTH = 360;

export default function TextLayerOverlay({
  layer: t,
  width,
  height,
  selected,
  onSelect,
  onMove,
}: {
  layer: TextLayer;
  width: number;
  height: number;
  selected: boolean;
  onSelect: () => void;
  onMove: (x: number, y: number) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxSize, setBoxSize] = useState({ w: 0, h: 0 });
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const startRef = useRef<{
    ptrX: number;
    ptrY: number;
    origX: number;
    origY: number;
    bw: number;
    bh: number;
  } | null>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setBoxSize({ w: el.offsetWidth, h: el.offsetHeight });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const k = Math.max(0.25, width / REFERENCE_WIDTH);
  const meta = fontMeta(t.font);

  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(max, 0));
  const pos = drag ?? {
    x: clamp(t.x * width, width - boxSize.w),
    y: clamp(t.y * height, height - boxSize.h),
  };

  const bg =
    t.bg === "none" ? "transparent" : t.bg === "solid" ? t.bgColor : `${t.bgColor}99`;

  return (
    <div
      ref={boxRef}
      role="button"
      tabIndex={0}
      onClick={e => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerDown={e => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        onSelect();
        const curW = boxRef.current?.offsetWidth ?? 0;
        const curH = boxRef.current?.offsetHeight ?? 0;
        startRef.current = {
          ptrX: e.clientX,
          ptrY: e.clientY,
          origX: clamp(t.x * width, width - curW),
          origY: clamp(t.y * height, height - curH),
          bw: curW,
          bh: curH,
        };
      }}
      onPointerMove={e => {
        const s = startRef.current;
        if (!s) return;
        const nx = clamp(s.origX + (e.clientX - s.ptrX), width - s.bw);
        const ny = clamp(s.origY + (e.clientY - s.ptrY), height - s.bh);
        setDrag({ x: nx, y: ny });
      }}
      onPointerUp={e => {
        const s = startRef.current;
        startRef.current = null;
        if (!s) return;
        const dx = e.clientX - s.ptrX;
        const dy = e.clientY - s.ptrY;
        setDrag(null);
        if (Math.abs(dx) + Math.abs(dy) < 3) return;
        const nx = clamp(s.origX + dx, width - s.bw);
        const ny = clamp(s.origY + dy, height - s.bh);
        onMove(nx / Math.max(width, 1), ny / Math.max(height, 1));
      }}
      style={{
        left: pos.x,
        top: pos.y,
        padding: `${4 * k}px ${10 * k}px`,
        borderRadius: 8 * k,
        maxWidth: width,
        opacity: t.opacity,
        backgroundColor: bg,
        transform: `rotate(${t.angle}deg)`,
        transformOrigin: "top left",
      }}
      className={`absolute cursor-move select-none whitespace-pre-wrap border-[1.5px] ${
        selected ? "border-dashed border-accent" : "border-transparent"
      }`}
    >
      <span
        style={{
          fontFamily: meta.family,
          fontWeight: meta.weight,
          color: t.color,
          fontSize: t.size * k,
          lineHeight: 1.25,
          letterSpacing: t.spacing * k,
          textAlign: t.align,
          textShadow: t.shadow ? "0 2px 6px rgba(0,0,0,0.55)" : "none",
          display: "block",
        }}
      >
        {t.upper ? t.text.toUpperCase() : t.text}
      </span>
    </div>
  );
}
