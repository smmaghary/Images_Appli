import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { RequestHandler } from "express";
import { env, serverVersion } from "../../config/env";
import { backgroundModel } from "../../services/backgroundModel";
import { bgCache } from "../../services/bgCache";
import { fileExists, isWritableDir } from "../../services/jsonStore";
import imagesRepository from "../images/ImagesRepository";
import productsRepository from "../products/ProductsRepository";

const lanUrls = (port: number, https: boolean): string[] => {
  const scheme = https ? "https" : "http";
  const urls = new Set<string>([`${scheme}://localhost:${port}`]);
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === "IPv4" && !address.internal) {
        urls.add(`${scheme}://${address.address}:${port}`);
      }
    }
  }
  return [...urls];
};

/** GET /api/system/status : tout ce qu'il faut pour diagnostiquer l'installation. */
const status: RequestHandler = async (req, res, next) => {
  try {
    const outputDir = env.output.dir;
    // Le dossier de destination est créé au premier besoin (pas d'erreur au démarrage).
    if (outputDir) {
      await fs.mkdir(outputDir, { recursive: true }).catch(() => undefined);
    }
    const outputExists = outputDir ? await fileExists(outputDir) : false;
    const outputWritable = outputDir && outputExists ? await isWritableDir(outputDir) : false;

    const [bgStatus, imagesCount, productsCount] = await Promise.all([
      backgroundModel.status(),
      imagesRepository.count(),
      productsRepository.count(),
    ]);

    const httpsEnabled = env.https.enabled;
    const urls = lanUrls(env.port, httpsEnabled);

    res.json({
      version: serverVersion,
      node: process.version,
      platform: `${process.platform} ${process.arch}`,
      now: new Date().toISOString(),
      uptimeSec: Math.round(process.uptime()),
      apiBase: `${req.protocol}://${req.get("host") ?? `localhost:${env.port}`}/api`,
      access: {
        port: env.port,
        host: env.host,
        httpsEnabled,
        urls,
        liveCameraAvailable: httpsEnabled,
      },
      output: {
        configured: Boolean(outputDir),
        dir: outputDir,
        rawDir: env.output.rawDir,
        exists: outputExists,
        writable: outputWritable,
        maxSize: env.output.maxSize,
        clientDist: await fileExists(path.join(env.clientDist, "index.html")),
      },
      bg: bgStatus,
      data: {
        dir: env.dataDir,
        images: imagesCount,
        products: productsCount,
      },
      limits: {
        uploadMaxMb: Math.round(env.uploadMaxBytes / (1024 * 1024)),
      },
    });
  } catch (error) {
    next(error);
  }
};

/** DELETE /api/system/bg-cache : vide le cache de détourage. */
const clearBgCache: RequestHandler = async (_req, res, next) => {
  try {
    const removed = await bgCache.clear();
    res.json({ removed });
  } catch (error) {
    next(error);
  }
};

export default { status, clearBgCache };
