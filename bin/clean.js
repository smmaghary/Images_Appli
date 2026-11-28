#!/usr/bin/env node
/** Supprime node_modules et les lockfiles (reset complet de l'installation). */
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const targets = [
  "node_modules",
  "client/node_modules",
  "server/node_modules",
  "client/dist",
  "server/dist",
  "package-lock.json",
];

for (const target of targets) {
  const full = path.join(root, target);
  if (!fs.existsSync(full)) continue;
  fs.rmSync(full, { recursive: true, force: true });
  console.log(`supprimé : ${target}`);
}

console.log("\nTerminé. Relance « npm install » pour réinstaller.");
