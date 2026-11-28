import { z } from "zod";

/** Rectangle en pixels, dans le repère de l'image envoyée par le client. */
export const rectSchema = z.object({
  x: z.number().min(0),
  y: z.number().min(0),
  width: z.number().positive(),
  height: z.number().positive(),
});
export type Rect = z.infer<typeof rectSchema>;

export const backgroundModeSchema = z.enum(["original", "white", "black", "transparent"]);
export type BackgroundMode = z.infer<typeof backgroundModeSchema>;

export const cutoutModeSchema = z.enum(["none", "auto", "zone"]);
export type CutoutMode = z.infer<typeof cutoutModeSchema>;

export const textPositionSchema = z.enum([
  "top-left",
  "top-center",
  "top-right",
  "center",
  "bottom-left",
  "bottom-center",
  "bottom-right",
]);
export type TextPosition = z.infer<typeof textPositionSchema>;

export const outputFormatSchema = z.enum(["png", "jpeg", "webp"]);
export type OutputFormat = z.infer<typeof outputFormatSchema>;

/**
 * Métadonnées envoyées avec l'image finale. Le client fait le rendu (aperçu = fichier),
 * le serveur valide, normalise (taille/format/poids), écrit sur disque et archive les métadonnées.
 */
export const saveImageMetaSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Le code produit est obligatoire")
    .max(64, "Code produit trop long (64 caractères max)")
    .regex(
      /^[\w.\- ]+$/u,
      "Code produit : lettres, chiffres, espace, point, tiret et _ uniquement",
    ),
  productName: z.string().trim().max(120).optional().default(""),
  notes: z.string().trim().max(500).optional().default(""),

  format: outputFormatSchema.default("png"),
  quality: z.coerce.number().int().min(1).max(100).default(92),

  background: z
    .object({
      mode: backgroundModeSchema.default("original"),
      color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/u)
        .optional(),
    })
    .default({ mode: "original" }),

  cutout: z
    .object({
      mode: cutoutModeSchema.default("none"),
      zone: rectSchema.nullable().optional().default(null),
      model: z.string().max(40).optional(),
      durationMs: z.coerce.number().min(0).max(600000).optional(),
    })
    .default({ mode: "none", zone: null }),

  text: z
    .object({
      value: z.string().max(300).default(""),
      color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/u)
        .default("#111111"),
      position: textPositionSchema.default("bottom-center"),
      fontSizePct: z.coerce.number().min(1).max(30).default(7),
      includeCode: z.boolean().default(false),
    })
    .default({
      value: "",
      color: "#111111",
      position: "bottom-center",
      fontSizePct: 7,
      includeCode: false,
    }),

  canvas: z
    .object({
      width: z.coerce.number().int().positive().max(8000),
      height: z.coerce.number().int().positive().max(8000),
      square: z.boolean().default(false),
      maxSize: z.coerce.number().int().min(200).max(8000).default(1600),
    })
    .optional(),

  source: z
    .object({
      originalWidth: z.coerce.number().int().positive().max(20000),
      originalHeight: z.coerce.number().int().positive().max(20000),
      croppedWidth: z.coerce.number().int().positive().max(20000),
      croppedHeight: z.coerce.number().int().positive().max(20000),
      crop: rectSchema.nullable().optional().default(null),
    })
    .optional(),
});

export type SaveImageMeta = z.infer<typeof saveImageMetaSchema>;

/** Enregistrement archivé dans storage/data/images.json. */
export type ImageRecord = {
  id: string;
  code: string;
  productName: string;
  notes: string;
  filename: string;
  /** Chemin relatif au dossier de sortie (sous-dossiers date inclus). */
  relativePath: string;
  /** Chemin absolu sur le disque. */
  absolutePath: string;
  format: OutputFormat;
  bytes: number;
  width: number;
  height: number;
  formatBeforeNormalize: string;
  background: { mode: BackgroundMode; color?: string };
  cutout: { mode: CutoutMode; zone: Rect | null; model?: string; durationMs?: number };
  text: {
    value: string;
    color: string;
    position: TextPosition;
    fontSizePct: number;
    includeCode: boolean;
  };
  source?: SaveImageMeta["source"];
  createdAt: string;
};

export type ProductRecord = {
  code: string;
  name: string;
  usageCount: number;
  firstSeenAt: string;
  lastUsedAt: string;
  lastSettings?: {
    format: OutputFormat;
    backgroundMode: BackgroundMode;
    cutoutMode: CutoutMode;
    textColor: string;
    textPosition: TextPosition;
    fontSizePct: number;
  };
};

export type BackgroundZone = Rect | null;
