import type { OutputFormat, TextOptions, TextPosition } from "../types";

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

/** Luminance relative (0 = noir, 1 = blanc) d'une couleur hexadécimale. */
export const hexLuminance = (hex: string): number => {
  const clean = hex.replace("#", "");
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  const channel = (value: number) =>
    value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

/** Contour de contraste : garantit la lisibilité sur fond blanc comme sur fond noir. */
export const contrastStroke = (color: string): string =>
  hexLuminance(color) > 0.45 ? "rgba(0, 0, 0, 0.8)" : "rgba(255, 255, 255, 0.92)";

const fontStack = '"Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", system-ui, sans-serif';

const wrapLine = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] => {
  if (!text) return [];
  const words = text.split(/\s+/u).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
};

const anchorOf = (
  position: TextPosition,
): { align: CanvasTextAlign; vertical: "top" | "center" | "bottom" } => {
  switch (position) {
    case "top-left":
      return { align: "left", vertical: "top" };
    case "top-center":
      return { align: "center", vertical: "top" };
    case "top-right":
      return { align: "right", vertical: "top" };
    case "center":
      return { align: "center", vertical: "center" };
    case "bottom-left":
      return { align: "left", vertical: "bottom" };
    case "bottom-right":
      return { align: "right", vertical: "bottom" };
    default:
      return { align: "center", vertical: "bottom" };
  }
};

export type TextDrawInput = {
  baseWidth: number;
  baseHeight: number;
  text: TextOptions;
  code: string;
};

/**
 * Dessine le texte sur le canvas. Le rendu est identique à l'aperçu puisque l'aperçu
 * EST le fichier final (même fonction, même canvas).
 */
export const drawTextOverlay = (ctx: CanvasRenderingContext2D, input: TextDrawInput): void => {
  const { text, code } = input;
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const reference = Math.min(width, height);
  const padding = Math.round(reference * 0.045);

  const mainSize = clamp(
    Math.round((reference * text.fontSizePct) / 100),
    12,
    Math.round(reference * 0.3),
  );
  const codeSize = Math.max(11, Math.round(mainSize * 0.78));

  const lines: { value: string; size: number }[] = [];
  if (text.includeCode && code.trim()) {
    ctx.font = `700 ${codeSize}px ${fontStack}`;
    for (const line of wrapLine(ctx, code.trim().toUpperCase(), width - padding * 2)) {
      lines.push({ value: line, size: codeSize });
    }
  }
  if (text.value.trim()) {
    ctx.font = `600 ${mainSize}px ${fontStack}`;
    const paragraphs = text.value.split(/\r?\n/u);
    for (const paragraph of paragraphs) {
      const wrapped = wrapLine(ctx, paragraph, width - padding * 2);
      if (wrapped.length === 0) {
        lines.push({ value: "", size: mainSize });
        continue;
      }
      for (const line of wrapped) lines.push({ value: line, size: mainSize });
    }
  }

  if (lines.length === 0) return;

  const lineHeightOf = (size: number) => Math.round(size * 1.25);
  const totalHeight = lines.reduce((sum, line) => sum + lineHeightOf(line.size), 0);
  const { align, vertical } = anchorOf(text.position);

  let cursorY: number;
  if (vertical === "top") cursorY = padding;
  else if (vertical === "bottom") cursorY = height - padding - totalHeight;
  else cursorY = Math.round((height - totalHeight) / 2);

  let x: number;
  if (align === "left") x = padding;
  else if (align === "right") x = width - padding;
  else x = Math.round(width / 2);

  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  const strokeColor = contrastStroke(text.color);

  for (const line of lines) {
    const lineHeight = lineHeightOf(line.size);
    const baselineY = cursorY + Math.round((lineHeight - line.size) / 2);
    ctx.font = `600 ${line.size}px ${fontStack}`;
    ctx.lineWidth = Math.max(2, Math.round(line.size * 0.16));
    ctx.strokeStyle = strokeColor;
    ctx.fillStyle = text.color;
    if (line.value) {
      ctx.strokeText(line.value, x, baselineY, width - padding * 2);
      ctx.fillText(line.value, x, baselineY, width - padding * 2);
    }
    cursorY += lineHeight;
  }
  ctx.restore();
};

export const canvasMimeType = (format: OutputFormat): string => {
  if (format === "jpeg") return "image/jpeg";
  if (format === "webp") return "image/webp";
  return "image/png";
};
