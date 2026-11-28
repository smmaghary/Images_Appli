import type { RequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "../../middlewares/errorHandler";
import { parseOrThrow } from "../../services/validation";
import productsRepository from "./ProductsRepository";

const upsertSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Le code produit est obligatoire")
    .max(64, "Code produit trop long")
    .regex(
      /^[\w.\- ]+$/u,
      "Code produit : lettres, chiffres, espace, point, tiret et _ uniquement",
    ),
  name: z.string().trim().max(120).optional().default(""),
});

/** GET /api/products?q= */
const browse: RequestHandler = async (req, res, next) => {
  try {
    const query = typeof req.query.q === "string" ? req.query.q : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    res.json(await productsRepository.browse(query, Number.isFinite(limit) ? limit : undefined));
  } catch (error) {
    next(error);
  }
};

/** GET /api/products/:code */
const read: RequestHandler = async (req, res, next) => {
  try {
    const product = await productsRepository.read(req.params.code);
    if (!product) throw new HttpError(404, "Produit inconnu");
    res.json(product);
  } catch (error) {
    next(error);
  }
};

/** POST /api/products — création/mise à jour manuelle d'un code produit. */
const upsert: RequestHandler = async (req, res, next) => {
  try {
    const payload = parseOrThrow(upsertSchema, req.body);
    res.status(201).json(await productsRepository.upsert(payload.code, payload.name));
  } catch (error) {
    next(error);
  }
};

export default { browse, read, upsert };
