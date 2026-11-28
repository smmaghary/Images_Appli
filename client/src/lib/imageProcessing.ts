import type { BackgroundMode, OutputFormat, Rect, TextOptions } from "../types";
import { canvasMimeType, drawTextOverlay } from "./textLayout";

export const createCanvas = (width: number, height: number): HTMLCanvasElement => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
};

export const getContext = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D indisponible sur ce navigateur");
  return ctx;
};

export const canvasToBlob = (
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Échec de l'encodage de l'image"));
      },
      type,
      quality,
    );
  });

/** Charge un blob image en ImageBitmap (orientation EXIF appliquée). */
export const loadBitmap = async (blob: Blob): Promise<ImageBitmap> => {
  try {
    return await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    return await createImageBitmap(blob);
  }
};

export type CropResult = { blob: Blob; width: number; height: number; rect: Rect };

/**
 * Recadre (côté client) la photo d'origine selon le rectangle choisi, en la ramenant
 * au maximum à `maxSize` px pour accélérer l'envoi au serveur.
 */
export const cropToBlob = async (
  source: ImageBitmap,
  crop: Rect,
  maxSize: number,
): Promise<CropResult> => {
  const sx = Math.max(0, Math.min(Math.round(crop.x), source.width - 1));
  const sy = Math.max(0, Math.min(Math.round(crop.y), source.height - 1));
  const sw = Math.max(1, Math.min(Math.round(crop.width), source.width - sx));
  const sh = Math.max(1, Math.min(Math.round(crop.height), source.height - sy));

  const scale = Math.min(1, maxSize / Math.max(sw, sh));
  const width = Math.max(1, Math.round(sw * scale));
  const height = Math.max(1, Math.round(sh * scale));

  const canvas = createCanvas(width, height);
  const ctx = getContext(canvas);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, width, height);

  const blob = await canvasToBlob(canvas, "image/jpeg", 0.95);
  return { blob, width, height, rect: { x: sx, y: sy, width: sw, height: sh } };
};

export type ComposeInput = {
  /** Image de base : photo recadrée ou détourage PNG. */
  base: ImageBitmap;
  /** Sous-rectangle de `base` à dessiner (recadrage auto sur le produit). */
  sourceRect?: Rect | null;
  background: BackgroundMode;
  backgroundColor?: string;
  format: OutputFormat;
  quality: number;
  square: boolean;
  maxSize: number;
  text: TextOptions;
  code: string;
};

export type ComposeResult = { blob: Blob; width: number; height: number };

const backgroundFill = (mode: BackgroundMode, customColor: string | undefined): string | null => {
  if (mode === "transparent") return null;
  if (mode === "black") return "#000000";
  if (mode === "white") return "#ffffff";
  return customColor ?? "#ffffff";
};

/**
 * Compose l'image finale : fond + produit + texte, éventuellement dans un cadre carré.
 * L'aperçu affiché et le fichier enregistré proviennent de cette même fonction.
 */
export const composeFinalImage = async (input: ComposeInput): Promise<ComposeResult> => {
  const { base } = input;
  const rect = input.sourceRect ?? { x: 0, y: 0, width: base.width, height: base.height };

  const scale = Math.min(1, input.maxSize / Math.max(rect.width, rect.height));
  const contentWidth = Math.max(1, Math.round(rect.width * scale));
  const contentHeight = Math.max(1, Math.round(rect.height * scale));

  const canvasWidth = input.square ? Math.max(contentWidth, contentHeight) : contentWidth;
  const canvasHeight = input.square ? Math.max(contentWidth, contentHeight) : contentHeight;

  const canvas = createCanvas(canvasWidth, canvasHeight);
  const ctx = getContext(canvas);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const fill = backgroundFill(input.background, input.backgroundColor);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  } else {
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  }

  const offsetX = Math.round((canvasWidth - contentWidth) / 2);
  const offsetY = Math.round((canvasHeight - contentHeight) / 2);
  ctx.drawImage(
    base,
    Math.round(rect.x),
    Math.round(rect.y),
    Math.round(rect.width),
    Math.round(rect.height),
    offsetX,
    offsetY,
    contentWidth,
    contentHeight,
  );

  drawTextOverlay(ctx, {
    baseWidth: canvasWidth,
    baseHeight: canvasHeight,
    text: input.text,
    code: input.code,
  });

  const blob = await canvasToBlob(
    canvas,
    canvasMimeType(input.format),
    input.format === "png" ? undefined : input.quality / 100,
  );

  return { blob, width: canvasWidth, height: canvasHeight };
};

/**
 * Boîte englobante du contenu opaque (détourage) : sert au bouton
 * « recadrer automatiquement sur le produit ».
 */
export const findContentBoundingBox = async (bitmap: ImageBitmap): Promise<Rect | null> => {
  const maxProbe = 420;
  const scale = Math.min(1, maxProbe / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = createCanvas(width, height);
  const ctx = getContext(canvas);
  ctx.drawImage(bitmap, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  const threshold = 12;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > threshold) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < 0 || maxY < 0) return null;

  const margin = 0.015;
  const naturalX = minX / scale;
  const naturalY = minY / scale;
  const naturalW = (maxX - minX + 1) / scale;
  const naturalH = (maxY - minY + 1) / scale;
  const padX = naturalW * margin;
  const padY = naturalH * margin;

  const x = Math.max(0, Math.round(naturalX - padX));
  const y = Math.max(0, Math.round(naturalY - padY));
  const right = Math.min(bitmap.width, Math.round(naturalX + naturalW + padX));
  const bottom = Math.min(bitmap.height, Math.round(naturalY + naturalH + padY));

  return { x, y, width: Math.max(8, right - x), height: Math.max(8, bottom - y) };
};

/** Dimensions d'une image affichée en object-fit: contain dans un conteneur. */
export const containRect = (
  containerWidth: number,
  containerHeight: number,
  imageWidth: number,
  imageHeight: number,
): { left: number; top: number; width: number; height: number; scale: number } => {
  const scale = Math.min(containerWidth / imageWidth, containerHeight / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return {
    left: (containerWidth - width) / 2,
    top: (containerHeight - height) / 2,
    width,
    height,
    scale,
  };
};
