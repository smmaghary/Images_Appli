import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import { createApp } from "./app";
import { env, serverVersion } from "./config/env";
import { backgroundModel } from "./services/backgroundModel";
import { createLogger } from "./services/logger";

const log = createLogger("server");

const lanAddresses = (): string[] => {
  const found: string[] = [];
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === "IPv4" && !address.internal) found.push(address.address);
    }
  }
  return found;
};

const app = createApp();

const boot = (): void => {
  const scheme = env.https.enabled ? "https" : "http";
  let server: http.Server | https.Server;

  if (env.https.enabled) {
    if (!fs.existsSync(env.https.keyPath) || !fs.existsSync(env.https.certPath)) {
      log.error(
        `HTTPS activé mais certificat introuvable (${env.https.keyPath} / ${env.https.certPath}). Lance « npm run cert ».`,
      );
      process.exit(1);
    }
    server = https.createServer(
      {
        key: fs.readFileSync(env.https.keyPath),
        cert: fs.readFileSync(env.https.certPath),
      },
      app,
    );
  } else {
    server = http.createServer(app);
  }

  server.listen(env.port, env.host, () => {
    log.info(`Capture Produits v${serverVersion} — ${env.nodeEnv}`);
    log.info(`Local      : ${scheme}://localhost:${env.port}`);
    for (const ip of lanAddresses()) {
      log.info(`Téléphone  : ${scheme}://${ip}:${env.port}`);
    }
    if (!env.output.dir) {
      log.warn(
        "OUTPUT_DIR n'est pas configuré : le traitement fonctionne mais l'enregistrement échouera. Renseigne server/.env.",
      );
    }
    log.info(`Modèle détourage : ${env.bg.model} — dossier modèles : ${env.bg.modelDir}`);
    if (!env.https.enabled) {
      log.info(
        "HTTP simple : la caméra « live » du navigateur est bloquée par les navigateurs ; utilise l'appareil photo natif ou active HTTPS (npm run cert).",
      );
    }
    // Préchauffe en tâche de fond : la première photo n'attend pas le chargement du modèle.
    void backgroundModel.warmup();
  });

  const shutdown = (signal: string) => {
    log.warn(`Arrêt demandé (${signal})…`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("unhandledRejection", (reason) => log.error("Promise rejetée non gérée", reason));
  process.on("uncaughtException", (error) => log.error("Exception non capturée", error));
};

boot();
