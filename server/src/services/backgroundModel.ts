import fs from "node:fs/promises";
import path from "node:path";
import * as ort from "onnxruntime-node";
import sharp from "sharp";
import { env } from "../config/env";
import type { Rect } from "../types";
import { createLogger } from "./logger";

const log = createLogger("bg-model");

type ModelSpec = {
  file: string;
  /** Côté d'entrée attendu par le réseau (carré). */
  size: number;
  mean: [number, number, number];
  std: [number, number, number];
  label: string;
  hint: string;
};

/**
 * Paramètres de prétraitement identiques à ceux de rembg (projet de référence du détourage
 * U²-Net / IS-Net). Le masque de sortie est normalisé min-max puis utilisé comme canal alpha.
 */
export const MODEL_SPECS: Record<string, ModelSpec> = {
  u2net: {
    file: "u2net.onnx",
    size: 320,
    mean: [0.485, 0.456, 0.406],
    std: [0.229, 0.224, 0.225],
    label: "U²-Net (généraliste)",
    hint: "Bon compromis vitesse/qualité, ~1-2 s par image.",
  },
  u2netp: {
    file: "u2netp.onnx",
    size: 320,
    mean: [0.485, 0.456, 0.406],
    std: [0.229, 0.224, 0.225],
    label: "U²-Net Lite (ultra rapide)",
    hint: "Le plus rapide, contours moins fins.",
  },
  silueta: {
    file: "silueta.onnx",
    size: 320,
    mean: [0.485, 0.456, 0.406],
    std: [0.229, 0.224, 0.225],
    label: "Silueta (léger, bon rapport)",
    hint: "Modèle compact, bon compromis pour photos produits.",
  },
  "isnet-general-use": {
    file: "isnet-general-use.onnx",
    size: 1024,
    mean: [0.5, 0.5, 0.5],
    std: [1, 1, 1],
    label: "IS-Net généraliste (qualité max)",
    hint: "Contours les plus précis, plus lent (3-10 s sur CPU).",
  },
};

export const isSupportedModel = (name: string): boolean => name in MODEL_SPECS;

export type BgResult = {
  /** PNG RGBA de la même taille que l'entrée, arrière-plan transparent. */
  png: Buffer;
  width: number;
  height: number;
  durationMs: number;
  model: string;
};

export type BgStatus = {
  model: string;
  label: string;
  hint: string;
  ready: boolean;
  filePath: string;
  fileSizeMb: number | null;
  inputSize: number;
  error: string | null;
};

class BackgroundModelService {
  private session: ort.InferenceSession | null = null;
  private loading: Promise<ort.InferenceSession> | null = null;
  private lastError: string | null = null;
  /** Une seule inférence à la fois : évite de saturer le CPU du serveur local. */
  private queue: Promise<unknown> = Promise.resolve();

  get modelPath(): string {
    const spec = MODEL_SPECS[env.bg.model] ?? MODEL_SPECS.u2net;
    return path.join(env.bg.modelDir, spec.file);
  }

  get spec(): ModelSpec {
    return MODEL_SPECS[env.bg.model] ?? MODEL_SPECS.u2net;
  }

  async fileSizeMb(): Promise<number | null> {
    try {
      const stat = await fs.stat(this.modelPath);
      return Math.round((stat.size / (1024 * 1024)) * 10) / 10;
    } catch {
      return null;
    }
  }

  async status(): Promise<BgStatus> {
    const sizeMb = await this.fileSizeMb();
    return {
      model: env.bg.model,
      label: this.spec.label,
      hint: this.spec.hint,
      ready: sizeMb !== null && this.lastError === null,
      filePath: this.modelPath,
      fileSizeMb: sizeMb,
      inputSize: this.spec.size,
      error:
        sizeMb === null
          ? `Modèle introuvable : ${this.spec.file}. Lance « npm run models:fetch » à la racine du projet.`
          : this.lastError,
    };
  }

  private async getSession(): Promise<ort.InferenceSession> {
    if (this.session) return this.session;
    if (this.loading) return this.loading;

    this.loading = (async () => {
      const modelPath = this.modelPath;
      try {
        await fs.access(modelPath);
      } catch {
        this.lastError = `Modèle ONNX absent : ${modelPath}`;
        throw Object.assign(new Error(this.lastError), { status: 503 });
      }
      const started = Date.now();
      log.info(`Chargement du modèle ${env.bg.model} (${modelPath})`);
      const cpuCount = (await import("node:os")).cpus().length;
      let session: ort.InferenceSession;
      try {
        session = await ort.InferenceSession.create(modelPath, {
          executionProviders: ["cpu"],
          graphOptimizationLevel: "all",
          // Arena et memory-pattern désactivés : consommation mémoire nettement plus basse,
          // ce qui compte sur un petit serveur local (le coût CPU reste négligeable ici).
          enableCpuMemArena: false,
          enableMemPattern: false,
          interOpNumThreads: 1,
          intraOpNumThreads: Math.max(1, Math.min(4, cpuCount - 1)),
        });
      } catch (loadError) {
        const raw = (loadError as Error).message ?? "échec inconnu";
        this.lastError = /allocation|memory/iu.test(raw)
          ? `Mémoire insuffisante pour charger le modèle ${env.bg.model} (${raw}). Libère de la RAM ou choisis un modèle plus léger : u2netp ou silueta.`
          : `Chargement du modèle impossible : ${raw}`;
        throw Object.assign(new Error(this.lastError), { status: 503 });
      }
      this.session = session;
      this.lastError = null;
      log.info(
        `Modèle prêt en ${Date.now() - started} ms (entrées: ${session.inputNames.join(", ")}, sorties: ${session.outputNames.join(", ")})`,
      );
      return session;
    })();

    try {
      return await this.loading;
    } finally {
      // En cas d'échec on autorise une nouvelle tentative au prochain appel.
      if (!this.session) this.loading = null;
    }
  }

  /** Préchauffe le modèle (utile au démarrage pour ne pas attendre à la première photo). */
  async warmup(): Promise<void> {
    try {
      const blank = await sharp({
        create: { width: 32, height: 32, channels: 3, background: "#ffffff" },
      })
        .png()
        .toBuffer();
      await this.removeBackground(blank);
      log.info("Préchauffage du modèle terminé");
    } catch (error) {
      log.warn(`Préchauffage impossible : ${(error as Error).message}`);
    }
  }

  /**
   * Détoure l'image. Si `zone` est fourni, l'inférence ne porte que sur cette zone
   * (l'utilisateur a recadré le produit pour aider l'identification), puis le résultat
   * est replacé dans le cadre d'origine ; le reste du cadre reste transparent.
   */
  async removeBackground(input: Buffer, zone?: Rect | null): Promise<BgResult> {
    const task = this.queue.then(() => this.runRemoveBackground(input, zone));
    this.queue = task.catch(() => undefined);
    return task;
  }

  private async runRemoveBackground(input: Buffer, zone?: Rect | null): Promise<BgResult> {
    const started = Date.now();
    const session = await this.getSession();

    // 1. Normalise l'orientation EXIF et récupère les dimensions réelles.
    const { data: oriented, info } = await sharp(input)
      .rotate()
      .toBuffer({ resolveWithObject: true });

    const width = info.width;
    const height = info.height;

    let cutout: Buffer;

    const target = zone ? clampZone(zone, width, height) : null;
    if (target && target.width >= 8 && target.height >= 8) {
      const zonePng = await sharp(oriented)
        .extract({
          left: target.x,
          top: target.y,
          width: target.width,
          height: target.height,
        })
        .png()
        .toBuffer();

      const zoneCutout = await this.matting(session, zonePng);

      // Recompose le détourage dans le cadre complet, position d'origine respectée.
      const transparentBase = await sharp({
        create: {
          width,
          height,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      })
        .png()
        .toBuffer();

      cutout = await sharp(transparentBase)
        .composite([{ input: zoneCutout, left: target.x, top: target.y }])
        .png()
        .toBuffer();
    } else {
      cutout = await this.matting(session, oriented);
    }

    return {
      png: cutout,
      width,
      height,
      durationMs: Date.now() - started,
      model: env.bg.model,
    };
  }

  /** Inférence + application du masque comme canal alpha, à la résolution d'origine. */
  private async matting(session: ort.InferenceSession, imageBuffer: Buffer): Promise<Buffer> {
    const spec = this.spec;
    const maxSide = env.bg.maxInputSize;

    // L'image d'inférence est plafonnée (BG_MAX_INPUT_SIZE) : inutile de décoder
    // un capteur 12 Mpx pour un réseau qui travaille en 320 ou 1024 px.
    const meta = await sharp(imageBuffer).metadata();
    const longestSide = Math.max(meta.width ?? 0, meta.height ?? 0);
    let inferenceSource = sharp(imageBuffer);
    if (longestSide > maxSide) {
      inferenceSource = inferenceSource.resize({
        width: maxSide,
        height: maxSide,
        fit: "inside",
        withoutEnlargement: true,
      });
    }

    const { data: rgb, info } = await inferenceSource
      .resize(spec.size, spec.size, { fit: "fill", kernel: "cubic" })
      .removeAlpha()
      .toColourspace("srgb")
      .raw()
      .toBuffer({ resolveWithObject: true });

    const pixels = spec.size * spec.size;
    const plane = new Float32Array(3 * pixels);
    for (let i = 0; i < pixels; i += 1) {
      plane[i] = (rgb[i * 3] / 255 - spec.mean[0]) / spec.std[0];
      plane[pixels + i] = (rgb[i * 3 + 1] / 255 - spec.mean[1]) / spec.std[1];
      plane[2 * pixels + i] = (rgb[i * 3 + 2] / 255 - spec.mean[2]) / spec.std[2];
    }

    const tensor = new ort.Tensor("float32", plane, [1, 3, info.width, info.height]);
    const inputName = session.inputNames[0];
    let outputs: Record<string, ort.Tensor>;
    try {
      outputs = await session.run({ [inputName]: tensor });
    } catch (runError) {
      const raw = (runError as Error).message ?? "échec inconnu";
      if (/allocation|memory/iu.test(raw)) {
        throw Object.assign(
          new Error(
            `Mémoire insuffisante pendant le détourage (${raw}). Ferme des applications ou choisis un modèle plus léger (u2netp, silueta).`,
          ),
          { status: 503 },
        );
      }
      throw runError;
    }
    const first = outputs[session.outputNames[0]];
    const raw = first.data as Float32Array;
    const dims = first.dims;

    // Le masque peut être [1,1,h,w] ou [1,h,w]
    const maskH = dims[dims.length - 2];
    const maskW = dims[dims.length - 1];
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < maskH * maskW; i += 1) {
      const value = raw[i];
      if (value < min) min = value;
      if (value > max) max = value;
    }
    const span = max - min || 1;
    const maskBytes = Buffer.alloc(maskH * maskW);
    for (let i = 0; i < maskH * maskW; i += 1) {
      maskBytes[i] = Math.max(0, Math.min(255, Math.round(((raw[i] - min) / span) * 255)));
    }

    // Masque à la résolution d'origine, porté par le canal alpha d'une image RGBA.
    // On passe par une image RGBA (et non un buffer « raw » monochrome) pour éviter
    // toute ambiguïté sur le nombre de canaux renvoyé par sharp.
    const maskRgbaSmall = Buffer.alloc(maskW * maskH * 4);
    for (let i = 0; i < maskW * maskH; i += 1) {
      const index = i * 4;
      maskRgbaSmall[index] = 255;
      maskRgbaSmall[index + 1] = 255;
      maskRgbaSmall[index + 2] = 255;
      maskRgbaSmall[index + 3] = maskBytes[i];
    }

    const { data: sourceRaw, info: sourceInfo } = await sharp(imageBuffer)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const sourceChannels = sourceInfo.channels;

    const { data: maskRaw, info: maskInfo } = await sharp(maskRgbaSmall, {
      raw: { width: maskW, height: maskH, channels: 4 },
    })
      .resize(sourceInfo.width, sourceInfo.height, { fit: "fill", kernel: "lanczos3" })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const pixelCount = sourceInfo.width * sourceInfo.height;
    const maskStride = maskInfo.channels;
    const maskAlphaOffset = maskStride - 1; // l'alpha est le dernier canal

    for (let i = 0; i < pixelCount; i += 1) {
      const maskAlpha = maskRaw[i * maskStride + maskAlphaOffset] ?? 0;
      const alphaIndex = i * sourceChannels + (sourceChannels - 1);
      const currentAlpha = sourceChannels === 4 ? sourceRaw[alphaIndex] : 255;
      // Le masque module l'opacité sans écraser une transparence déjà présente.
      sourceRaw[alphaIndex] = Math.round((currentAlpha * maskAlpha) / 255);
    }

    return sharp(sourceRaw, {
      raw: { width: sourceInfo.width, height: sourceInfo.height, channels: sourceChannels },
    })
      .png({ compressionLevel: 6 })
      .toBuffer();
  }
}

const clampZone = (zone: Rect, width: number, height: number): Rect => {
  const x = Math.max(0, Math.min(Math.round(zone.x), width - 1));
  const y = Math.max(0, Math.min(Math.round(zone.y), height - 1));
  const zoneWidth = Math.max(1, Math.min(Math.round(zone.width), width - x));
  const zoneHeight = Math.max(1, Math.min(Math.round(zone.height), height - y));
  return { x, y, width: zoneWidth, height: zoneHeight };
};

export const backgroundModel = new BackgroundModelService();
