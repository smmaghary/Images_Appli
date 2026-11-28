import fs from "node:fs/promises";
import path from "node:path";
import type { RequestHandler } from "express";
import sharp from "sharp";
import { env } from "../../config/env";
import { HttpError } from "../../middlewares/errorHandler";
import { MODEL_SPECS, backgroundModel } from "../../services/backgroundModel";
import { bgCache } from "../../services/bgCache";
import { createLogger } from "../../services/logger";
import { parseJsonField, parseOrThrow } from "../../services/validation";
import { type Rect, rectSchema } from "../../types";

const log = createLogger("background");

/**
 * POST /api/background/remove
 * Corps multipart :
 *   - image : photo (déjà recadrée côté client)
 *   - zone  : JSON optionnel { x, y, width, height } pour un détourage ciblé
 * Réponse : PNG RGBA (arrière-plan transparent) aux dimensions de l'image envoyée.
 */
const remove: RequestHandler = async (req, res, next) => {
  try {
    if (!req.file) {
      throw new HttpError(400, "Aucune image reçue (champ « image » attendu).");
    }

    const zoneRaw = parseJsonField(req.body?.zone);
    const zone: Rect | null = zoneRaw ? parseOrThrow(rectSchema, zoneRaw) : null;

    const cached = await bgCache.get(req.file.buffer, zone);
    if (cached) {
      const meta = await sharp(cached).metadata();
      res.setHeader("Content-Type", "image/png");
      res.setHeader("X-Bg-Model", env.bg.model);
      res.setHeader("X-Bg-Cached", "1");
      res.setHeader("X-Bg-Duration-Ms", "0");
      res.setHeader("X-Bg-Width", String(meta.width ?? 0));
      res.setHeader("X-Bg-Height", String(meta.height ?? 0));
      res.setHeader("Cache-Control", "no-store");
      res.send(cached);
      return;
    }

    const result = await backgroundModel.removeBackground(req.file.buffer, zone);
    await bgCache.set(req.file.buffer, zone, result.png);

    log.info(
      `Détourage ${result.width}x${result.height} en ${result.durationMs} ms (zone: ${
        zone ? `${zone.width}x${zone.height}@${zone.x},${zone.y}` : "aucune"
      })`,
    );

    res.setHeader("Content-Type", "image/png");
    res.setHeader("X-Bg-Model", result.model);
    res.setHeader("X-Bg-Cached", "0");
    res.setHeader("X-Bg-Duration-Ms", String(result.durationMs));
    res.setHeader("X-Bg-Width", String(result.width));
    res.setHeader("X-Bg-Height", String(result.height));
    res.setHeader("Cache-Control", "no-store");
    res.send(result.png);
  } catch (error) {
    next(error);
  }
};

/** GET /api/background/status : état du modèle de détourage. */
const status: RequestHandler = async (_req, res, next) => {
  try {
    res.json(await backgroundModel.status());
  } catch (error) {
    next(error);
  }
};

/** GET /api/background/models : modèles disponibles sur le disque. */
const models: RequestHandler = async (_req, res, next) => {
  try {
    const entries = await Promise.all(
      Object.entries(MODEL_SPECS).map(async ([name, spec]) => {
        let sizeMb: number | null = null;
        try {
          const stat = await fs.stat(path.join(env.bg.modelDir, spec.file));
          sizeMb = Math.round((stat.size / (1024 * 1024)) * 10) / 10;
        } catch {
          sizeMb = null;
        }
        return {
          name,
          file: spec.file,
          label: spec.label,
          hint: spec.hint,
          inputSize: spec.size,
          installed: sizeMb !== null,
          sizeMb,
          active: name === env.bg.model,
        };
      }),
    );
    res.json({ active: env.bg.model, models: entries });
  } catch (error) {
    next(error);
  }
};

export default { remove, status, models };
