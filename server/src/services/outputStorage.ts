import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { Metadata, OutputInfo } from "sharp";
import { env } from "../config/env";
import type { OutputFormat, SaveImageMeta } from "../types";

export type PreparedImage = {
  buffer: Buffer;
  format: OutputFormat;
  width: number;
  height: number;
  inputFormat: string;
  inputBytes: number;
};

export type WrittenFile = {
  filename: string;
  relativePath: string;
  absolutePath: string;
  bytes: number;
};

const HEX_TO_RGB = (hex: string): { r: number; g: number; b: number } => {
  const clean = hex.replace("#", "");
  return {
    r: Number.parseInt(clean.slice(0, 2), 16),
    g: Number.parseInt(clean.slice(2, 4), 16),
    b: Number.parseInt(clean.slice(4, 6), 16),
  };
};

/** Image reçue illisible / format non décodable (HEIC sans support, fichier tronqué…). */
export class UnreadableImageError extends Error {
  status = 400;
  constructor(cause?: string) {
    super(
      `Image illisible ou format non supporté${cause ? ` (${cause})` : ""}. Reprends la photo : le format attendu est JPEG, PNG ou WebP.`,
    );
    this.name = "UnreadableImageError";
  }
}

/**
 * Normalise l'image reçue du téléphone : orientation EXIF, taille maximale, format et poids.
 * Le rendu (cadre, fond, texte) a déjà été fait côté client : l'aperçu est donc identique au fichier.
 */
export const prepareImage = async (input: Buffer, meta: SaveImageMeta): Promise<PreparedImage> => {
  if (input.length < 64) throw new UnreadableImageError("fichier vide ou tronqué");

  let inputMeta: Metadata;
  try {
    inputMeta = await sharp(input).metadata();
  } catch (error) {
    throw new UnreadableImageError((error as Error).message.split("\n")[0]);
  }
  if (!inputMeta.width || !inputMeta.height) {
    throw new UnreadableImageError(
      `dimensions inconnues (${inputMeta.format ?? "format inconnu"})`,
    );
  }

  const maxSize = Math.min(meta.canvas?.maxSize ?? env.output.maxSize, env.output.maxSize);

  let pipeline = sharp(input).rotate();

  const sourceWidth = inputMeta.width ?? 0;
  const sourceHeight = inputMeta.height ?? 0;
  if (Math.max(sourceWidth, sourceHeight) > maxSize) {
    pipeline = pipeline.resize({
      width: maxSize,
      height: maxSize,
      fit: "inside",
      withoutEnlargement: true,
    });
  }

  const format = meta.format;
  if (format === "jpeg") {
    pipeline = pipeline.flatten({
      background: meta.background.color ? HEX_TO_RGB(meta.background.color) : "#ffffff",
    });
  }

  if (format === "png") {
    pipeline = pipeline.png({ compressionLevel: 9, adaptiveFiltering: true, palette: false });
  } else if (format === "jpeg") {
    pipeline = pipeline.jpeg({ quality: meta.quality, mozjpeg: true, chromaSubsampling: "4:4:4" });
  } else {
    pipeline = pipeline.webp({ quality: meta.quality, effort: 4 });
  }

  let data: Buffer;
  let info: OutputInfo;
  try {
    const result = await pipeline.toBuffer({ resolveWithObject: true });
    data = result.data;
    info = result.info;
  } catch (error) {
    throw new UnreadableImageError((error as Error).message.split("\n")[0]);
  }

  return {
    buffer: data,
    format,
    width: info.width,
    height: info.height,
    inputFormat: inputMeta.format ?? "unknown",
    inputBytes: input.length,
  };
};

const RESERVED_WINDOWS_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/iu;
const FORBIDDEN_PATH_CHARS = '<>:"/\\|?*';

/** Remplace les caractères interdits par un tiret (sans regex sur les caractères de contrôle). */
const stripForbiddenChars = (value: string): string =>
  Array.from(value)
    .map((char) => {
      const code = char.codePointAt(0) ?? 0;
      if (code < 32 || code === 127) return "-";
      return FORBIDDEN_PATH_CHARS.includes(char) ? "-" : char;
    })
    .join("");

/** Rend un code produit utilisable comme nom de fichier (Windows + Linux). */
export const sanitizeFilenameStem = (code: string): string => {
  const cleaned = stripForbiddenChars(code.trim())
    .replace(/\s+/gu, "_")
    .replace(/[.\s]+$/u, "")
    .replace(/-{2,}/gu, "-")
    .slice(0, 80);
  const fallback = cleaned || "produit";
  return RESERVED_WINDOWS_NAMES.test(fallback) ? `${fallback}_img` : fallback;
};

export class OutputNotConfiguredError extends Error {
  status = 400;
  constructor() {
    super(
      "Dossier de destination non configuré : renseigne OUTPUT_DIR dans server/.env (ex. D:\\Photos\\Produits).",
    );
    this.name = "OutputNotConfiguredError";
  }
}

/** Écrit directement dans OUTPUT_DIR sous le nom code.ext, en remplaçant le fichier existant. */
export const writeOutputFile = async (
  prepared: PreparedImage,
  options: { code: string; format: OutputFormat },
): Promise<WrittenFile> => {
  if (!env.output.dir) throw new OutputNotConfiguredError();

  const targetDir = env.output.dir;
  await fs.mkdir(targetDir, { recursive: true });

  const stem = sanitizeFilenameStem(options.code);
  const ext = options.format === "jpeg" ? "jpg" : options.format;
  const filename = `${stem}.${ext}`;
  const absolutePath = path.join(targetDir, filename);

  await Promise.all(
    ["jpg", "png", "webp"]
      .filter((extension) => extension !== ext)
      .map((extension) => fs.unlink(path.join(targetDir, `${stem}.${extension}`)).catch(() => undefined)),
  );

  await fs.writeFile(absolutePath, prepared.buffer);
  const stat = await fs.stat(absolutePath);

  return {
    filename,
    relativePath: filename,
    absolutePath,
    bytes: stat.size,
  };
};
