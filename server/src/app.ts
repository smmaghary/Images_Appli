import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { errorHandler, notFoundApi } from "./middlewares/errorHandler";
import router from "./router";
import { createLogger } from "./services/logger";

const log = createLogger("express");

const PRIVATE_IP_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|(\d{1,3}\.){3}\d{1,3})(:\d{1,5})?$/u;

const NOT_BUILT_PAGE = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Capture Produits — client non compilé</title>
<style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;padding:2rem;line-height:1.6}
code{background:#1e293b;padding:.15rem .4rem;border-radius:.3rem}</style></head>
<body><h1>Client React non compilé</h1>
<p>L'API répond, mais le dossier <code>client/dist</code> est absent.</p>
<p>En développement : lance <code>npm run dev</code> à la racine et ouvre <code>http://localhost:5173</code>.</p>
<p>En utilisation « téléphone » : lance <code>npm run build</code> puis <code>npm start</code>, et ouvre
<code>http://&lt;IP-du-serveur&gt;:${env.port}</code>.</p>
</body></html>`;

export const createApp = () => {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:"],
          mediaSrc: ["'self'", "blob:"],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", "data:"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          // Indispensable en HTTP simple sur le réseau local : ne pas forcer le HTTPS.
          upgradeInsecureRequests: null,
        },
      },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
      referrerPolicy: { policy: "no-referrer" },
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        // Pas d'en-tête Origin : même origine (app servie par Express) ou client natif.
        if (!origin) {
          callback(null, true);
          return;
        }
        if (
          env.corsOrigins.includes(origin) ||
          (!env.isProduction && PRIVATE_IP_ORIGIN.test(origin))
        ) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origine non autorisée : ${origin}`));
      },
      methods: ["GET", "POST", "DELETE", "OPTIONS"],
      maxAge: 86400,
    }),
  );

  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: false, limit: "2mb" }));

  app.use((req, res, next) => {
    const started = process.hrtime.bigint();
    res.on("finish", () => {
      const ms = Number(process.hrtime.bigint() - started) / 1_000_000;
      const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "debug";
      log[level](`${req.method} ${req.originalUrl} → ${res.statusCode} (${ms.toFixed(0)} ms)`);
    });
    next();
  });

  app.use("/api", router);
  app.use("/api", notFoundApi);

  // Application React compilée (un seul port pour tout : API + client).
  const clientIndex = path.join(env.clientDist, "index.html");
  const hasClient = fs.existsSync(clientIndex);

  app.use(
    express.static(env.clientDist, {
      index: false,
      maxAge: env.isProduction ? "1h" : 0,
      etag: true,
    }),
  );

  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) {
      next();
      return;
    }
    if (!hasClient) {
      res.status(503).type("html").send(NOT_BUILT_PAGE);
      return;
    }
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(clientIndex);
  });

  app.use(errorHandler);
  return app;
};
