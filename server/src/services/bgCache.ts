import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env";
import type { Rect } from "../types";
import { createLogger } from "./logger";

const log = createLogger("bg-cache");

const cacheDir = path.resolve(env.tmpDir, "bg-cache");

const keyOf = (buffer: Buffer, zone: Rect | null | undefined): string => {
  const hash = crypto.createHash("sha256");
  hash.update(buffer);
  hash.update(JSON.stringify(zone ?? null));
  hash.update(env.bg.model);
  return hash.digest("hex");
};

const fileOf = (key: string): string => path.join(cacheDir, `${key}.png`);

let lastSweep = 0;

/** Purge opportuniste des entrées trop anciennes (au plus une fois par heure). */
const sweep = async (): Promise<void> => {
  if (env.bg.cacheTtlHours <= 0) return;
  const now = Date.now();
  if (now - lastSweep < 60 * 60 * 1000) return;
  lastSweep = now;
  try {
    const entries = await fs.readdir(cacheDir, { withFileTypes: true });
    const maxAgeMs = env.bg.cacheTtlHours * 60 * 60 * 1000;
    let removed = 0;
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".png")) continue;
      const full = path.join(cacheDir, entry.name);
      const stat = await fs.stat(full);
      if (now - stat.mtimeMs > maxAgeMs) {
        await fs.unlink(full).catch(() => undefined);
        removed += 1;
      }
    }
    if (removed > 0) log.debug(`Purge du cache détourage : ${removed} fichier(s)`);
  } catch {
    // Cache absent : rien à faire.
  }
};

export const bgCache = {
  async get(buffer: Buffer, zone: Rect | null | undefined): Promise<Buffer | null> {
    if (!env.bg.cacheEnabled) return null;
    try {
      await sweep();
      return await fs.readFile(fileOf(keyOf(buffer, zone)));
    } catch {
      return null;
    }
  },

  async set(buffer: Buffer, zone: Rect | null | undefined, png: Buffer): Promise<void> {
    if (!env.bg.cacheEnabled) return;
    try {
      await fs.mkdir(cacheDir, { recursive: true });
      const target = fileOf(keyOf(buffer, zone));
      await fs.writeFile(target, png);
    } catch (error) {
      log.warn(`Impossible d'écrire le cache détourage : ${(error as Error).message}`);
    }
  },

  async clear(): Promise<number> {
    try {
      const entries = await fs.readdir(cacheDir, { withFileTypes: true });
      let removed = 0;
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        await fs.unlink(path.join(cacheDir, entry.name)).catch(() => undefined);
        removed += 1;
      }
      return removed;
    } catch {
      return 0;
    }
  },
};
