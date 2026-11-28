import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

/**
 * Racine du workspace serveur. Fonctionne aussi bien depuis src/ (tsx en dev)
 * que depuis dist/ (build compilé), car les deux sont à la même profondeur.
 */
export const SERVER_ROOT = path.resolve(__dirname, "../..");
export const REPO_ROOT = path.resolve(SERVER_ROOT, "..");

/** Variables fournies par l'environnement réel (shell, service, docker) : prioritaires. */
const shellEnvSnapshot = { ...process.env };

dotenv.config({ path: path.join(SERVER_ROOT, ".env") });
// .env.local (optionnel) écrase le .env : pratique pour tester un autre dossier de sortie.
dotenv.config({ path: path.join(SERVER_ROOT, ".env.local"), override: true });
// Priorité finale :  variables du shell  >  .env.local  >  .env
for (const [key, value] of Object.entries(shellEnvSnapshot)) {
  if (value !== undefined) process.env[key] = value;
}

/** Coerce "true"/"1"/"oui"/"on" en booléen, avec valeur par défaut si vide. */
const bool = (fallback: boolean) =>
  z.preprocess((value) => {
    if (value === undefined || value === null || value === "") return fallback;
    if (typeof value === "boolean") return value;
    return ["1", "true", "yes", "oui", "on"].includes(String(value).trim().toLowerCase());
  }, z.boolean());

const schema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().int().positive().max(65535).default(3310),
  HOST: z.string().default("0.0.0.0"),
  CORS_ORIGINS: z.string().default(""),

  // Destination des images traitées
  OUTPUT_DIR: z.string().optional().default(""),
  OUTPUT_MAX_SIZE: z.coerce.number().int().min(200).max(8000).default(1600),

  // Détourage
  BG_MODEL: z.enum(["u2net", "u2netp", "silueta", "isnet-general-use"]).default("u2net"),
  BG_MODEL_DIR: z.string().default("./models"),
  BG_MAX_INPUT_SIZE: z.coerce.number().int().min(320).max(4000).default(1600),
  BG_CACHE_ENABLED: bool(true),
  BG_CACHE_TTL_HOURS: z.coerce.number().min(0).max(720).default(12),

  // Données locales (JSON)
  DATA_DIR: z.string().default("./storage/data"),

  UPLOAD_MAX_MB: z.coerce.number().positive().max(200).default(30),

  // HTTPS auto-signé (obligatoire pour la caméra live dans le navigateur du téléphone)
  HTTPS_ENABLED: bool(false),
  HTTPS_KEY_PATH: z.string().default("../certs/server.key"),
  HTTPS_CERT_PATH: z.string().default("../certs/server.crt"),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `  - ${issue.path.join(".") || "(racine)"} : ${issue.message}`)
    .join("\n");
  throw new Error(`Configuration invalide dans server/.env :\n${details}`);
}

const raw = parsed.data;

/** Résout un chemin relatif par rapport à la racine du serveur. */
export const resolveFromServer = (target: string): string =>
  path.isAbsolute(target) ? path.normalize(target) : path.resolve(SERVER_ROOT, target);

const outputDir = raw.OUTPUT_DIR.trim();

export const env = {
  nodeEnv: raw.NODE_ENV,
  isProduction: raw.NODE_ENV === "production",
  port: raw.PORT,
  host: raw.HOST,

  corsOrigins: raw.CORS_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),

  output: {
    /** Chemin absolu du dossier de destination, ou null si non configuré. */
    dir: outputDir ? resolveFromServer(outputDir) : null,
    rawDir: outputDir,
    maxSize: raw.OUTPUT_MAX_SIZE,
  },

  bg: {
    model: raw.BG_MODEL,
    modelDir: resolveFromServer(raw.BG_MODEL_DIR),
    maxInputSize: raw.BG_MAX_INPUT_SIZE,
    cacheEnabled: raw.BG_CACHE_ENABLED,
    cacheTtlHours: raw.BG_CACHE_TTL_HOURS,
  },

  dataDir: resolveFromServer(raw.DATA_DIR),
  storageDir: path.resolve(SERVER_ROOT, "storage"),
  tmpDir: path.resolve(SERVER_ROOT, "tmp"),

  uploadMaxBytes: Math.round(raw.UPLOAD_MAX_MB * 1024 * 1024),

  https: {
    enabled: raw.HTTPS_ENABLED,
    keyPath: resolveFromServer(raw.HTTPS_KEY_PATH),
    certPath: resolveFromServer(raw.HTTPS_CERT_PATH),
  },

  clientDist: path.resolve(REPO_ROOT, "client", "dist"),
  serverRoot: SERVER_ROOT,
  repoRoot: REPO_ROOT,
} as const;

/** Version lue dans le package.json du serveur (pas d'import JSON hors rootDir). */
export const serverVersion: string = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(SERVER_ROOT, "package.json"), "utf8"));
    return String(pkg.version ?? "0.0.0");
  } catch {
    return "0.0.0";
  }
})();
