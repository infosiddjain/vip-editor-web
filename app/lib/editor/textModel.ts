export const SWATCHES = [
  "#FFFFFF",
  "#000000",
  "#3A0D2C",
  "#6A1B4D",
  "#D9B1C7",
  "#C6A24B",
  "#E53935",
  "#FB8C00",
  "#FDD835",
  "#43A047",
  "#00ACC1",
  "#1E88E5",
  "#8E24AA",
  "#6D4C41",
  "#9E9E9E",
];

export const TEXT_FONTS = [
  { label: "Modern", value: "Poppins-Bold", family: "'Poppins-Bold', 'Poppins', sans-serif", weight: "700" },
  { label: "Light", value: "Poppins-Regular", family: "'Poppins-Regular', 'Poppins', sans-serif", weight: "400" },
  { label: "Poster", value: "BebasNeue-Regular", family: "'BebasNeue-Regular', sans-serif", weight: "400" },
  { label: "Classic", value: "AbrilFatface-Regular", family: "'AbrilFatface-Regular', serif", weight: "400" },
  { label: "Script", value: "Pacifico-Regular", family: "'Pacifico-Regular', cursive", weight: "400" },
  { label: "Retro", value: "Lobster-Regular", family: "'Lobster-Regular', cursive", weight: "400" },
  { label: "Marker", value: "PermanentMarker-Regular", family: "'PermanentMarker-Regular', cursive", weight: "400" },
];

export const fontMeta = (value: string) =>
  TEXT_FONTS.find(f => f.value === value) ?? TEXT_FONTS[0];

export type TextLayer = {
  id: string;
  text: string;
  font: string;
  color: string;
  size: number;
  align: "left" | "center" | "right";
  bg: "none" | "solid" | "soft";
  bgColor: string;
  shadow: boolean;
  upper: boolean;
  spacing: number;
  opacity: number;
  angle: number;
  x: number; // 0..1 of canvas width
  y: number; // 0..1 of canvas height
  start?: number;
  end?: number;
};

export const newTextLayer = (patch: Partial<TextLayer> = {}): TextLayer => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  text: "Your text",
  font: "Poppins-Bold",
  color: "#FFFFFF",
  size: 32,
  align: "center",
  bg: "none",
  bgColor: "#6A1B4D",
  shadow: true,
  upper: false,
  spacing: 0,
  opacity: 1,
  angle: 0,
  x: 0.25,
  y: 0.4,
  ...patch,
});

const REFERENCE_WIDTH = 360;

export function drawTextLayersOnCanvas(
  ctx: CanvasRenderingContext2D,
  layers: TextLayer[],
  width: number,
  height: number,
  time?: number,
) {
  const k = width / REFERENCE_WIDTH;
  for (const t of layers) {
    if (!t.text.trim()) continue;
    if (time !== undefined && (time < (t.start ?? 0) || time > (t.end ?? Infinity))) {
      continue;
    }

    const meta = fontMeta(t.font);
    const fontSize = t.size * k;
    const lineHeight = fontSize * 1.25;
    const padX = 10 * k;
    const padY = 4 * k;
    const radius = 8 * k;
    const content = t.upper ? t.text.toUpperCase() : t.text;
    const lines = content.split("\n");

    ctx.save();
    ctx.globalAlpha = t.opacity;
    ctx.font = `${meta.weight} ${fontSize}px ${meta.family}`;
    if ("letterSpacing" in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${t.spacing * k}px`;
    }

    const maxLineW = Math.max(
      ...lines.map(l => {
        const m = ctx.measureText(l);
        return m.width + Math.max(0, l.length - 1) * (t.spacing * k * 0.1);
      }),
      20 * k,
    );
    const boxW = Math.min(maxLineW + padX * 2, width);
    const boxH = lines.length * lineHeight + padY * 2;
    const fit = boxH > height ? height / boxH : 1;

    const px = Math.min(Math.max(t.x * width, 0), Math.max(width - boxW * fit, 0));
    const py = Math.min(Math.max(t.y * height, 0), Math.max(height - boxH * fit, 0));

    ctx.translate(px, py);
    ctx.scale(fit, fit);
    ctx.rotate((t.angle * Math.PI) / 180);

    if (t.bg !== "none") {
      ctx.save();
      ctx.fillStyle = t.bg === "solid" ? t.bgColor : `${t.bgColor}99`;
      ctx.beginPath();
      ctx.roundRect(0, 0, boxW, boxH, radius);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = t.color;
    ctx.textBaseline = "top";
    if (t.shadow) {
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = 6 * k;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 2 * k;
    }

    lines.forEach((line, idx) => {
      const lw = ctx.measureText(line).width;
      let tx = padX;
      if (t.align === "center") tx = boxW / 2 - lw / 2;
      else if (t.align === "right") tx = boxW - padX - lw;
      ctx.fillText(line, tx, padY + idx * lineHeight);
    });

    ctx.restore();
  }
}
