import fs from "node:fs/promises";
import type { RequestHandler } from "express";
import { HttpError } from "../../middlewares/errorHandler";
import { createLogger } from "../../services/logger";
import { prepareImage, writeOutputFile } from "../../services/outputStorage";
import { parseOrThrow } from "../../services/validation";
import { type ImageRecord, saveImageMetaSchema } from "../../types";
import productsRepository from "../products/ProductsRepository";
import imagesRepository from "./ImagesRepository";

const log = createLogger("images");

/**
 * POST /api/images
 * Corps multipart :
 *   - image : l'image FINALE composée par le client (fond + texte + cadre déjà appliqués)
 *   - meta  : JSON des options utilisées (code produit, détourage, texte, format…)
 * Réponse : l'enregistrement archivé (201).
 */
const create: RequestHandler = async (req, res, next) => {
  try {
    if (!req.file) {
      throw new HttpError(400, "Aucune image reçue (champ « image » attendu).");
    }

    const parsedMeta = req.body?.meta;
    if (!parsedMeta) {
      throw new HttpError(400, "Métadonnées manquantes (champ « meta » attendu).");
    }
    let rawMeta: unknown;
    try {
      rawMeta = typeof parsedMeta === "string" ? JSON.parse(parsedMeta) : parsedMeta;
    } catch {
      throw new HttpError(400, "Champ « meta » : JSON invalide.");
    }

    const meta = parseOrThrow(saveImageMetaSchema, rawMeta);
    const prepared = await prepareImage(req.file.buffer, meta);
    const written = await writeOutputFile(prepared, {
      code: meta.code,
      format: prepared.format,
    });

    const record: ImageRecord = {
      id: "",
      code: meta.code.trim(),
      productName: meta.productName ?? "",
      notes: meta.notes ?? "",
      filename: written.filename,
      relativePath: written.relativePath,
      absolutePath: written.absolutePath,
      format: prepared.format,
      bytes: written.bytes,
      width: prepared.width,
      height: prepared.height,
      formatBeforeNormalize: prepared.inputFormat,
      background: meta.background,
      cutout: meta.cutout,
      text: meta.text,
      source: meta.source,
      createdAt: new Date().toISOString(),
    };

    const stored = await imagesRepository.add(record);
    await productsRepository.upsertFromSave(meta);

    log.info(
      `Image enregistrée : ${written.filename} (${prepared.width}x${prepared.height}, ${Math.round(
        written.bytes / 1024,
      )} Ko) → ${written.absolutePath}`,
    );

    res.status(201).json(stored);
  } catch (error) {
    next(error);
  }
};

/** GET /api/images?limit=&offset=&code=&q= */
const browse: RequestHandler = async (req, res, next) => {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const offset = req.query.offset ? Number(req.query.offset) : undefined;
    const code = typeof req.query.code === "string" ? req.query.code : undefined;
    const query = typeof req.query.q === "string" ? req.query.q : undefined;

    const result = await imagesRepository.browse({
      limit: Number.isFinite(limit) ? limit : undefined,
      offset: Number.isFinite(offset) ? offset : undefined,
      code,
      query,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

/** GET /api/images/:id */
const read: RequestHandler = async (req, res, next) => {
  try {
    const record = await imagesRepository.read(req.params.id);
    if (!record) throw new HttpError(404, "Image introuvable");
    res.json(record);
  } catch (error) {
    next(error);
  }
};

/** GET /api/images/:id/file[?download=1] */
const file: RequestHandler = async (req, res, next) => {
  try {
    const record = await imagesRepository.read(req.params.id);
    if (!record) throw new HttpError(404, "Image introuvable");
    try {
      await fs.access(record.absolutePath);
    } catch {
      throw new HttpError(410, "Le fichier a été déplacé ou supprimé du dossier de sortie");
    }
    if (req.query.download) {
      res.download(record.absolutePath, record.filename);
      return;
    }
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.sendFile(record.absolutePath);
  } catch (error) {
    next(error);
  }
};

/** DELETE /api/images/:id[?deleteFile=0] */
const destroy: RequestHandler = async (req, res, next) => {
  try {
    const record = await imagesRepository.destroy(req.params.id);
    if (!record) throw new HttpError(404, "Image introuvable");

    if (req.query.deleteFile !== "0") {
      await fs.unlink(record.absolutePath).catch(() => undefined);
    }
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export default { create, browse, read, file, destroy };
