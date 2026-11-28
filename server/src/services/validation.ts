import { z } from "zod";
import { HttpError } from "../middlewares/errorHandler";

/** Valide une entrée et transforme les erreurs Zod en 400 lisibles côté client. */
export const parseOrThrow = <T extends z.ZodTypeAny>(schema: T, value: unknown): z.output<T> => {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const details = result.error.issues.map((issue) => ({
    field: issue.path.join(".") || "(racine)",
    message: issue.message,
  }));
  throw new HttpError(400, details[0]?.message ?? "Données invalides", details);
};

/** Accepte un champ multipart contenant du JSON (meta, zone...). */
export const parseJsonField = (value: unknown): unknown => {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(String(value));
  } catch {
    throw new HttpError(400, "Champ JSON invalide dans le formulaire");
  }
};
