#!/usr/bin/env node
/**
 * Affiche les adresses à ouvrir depuis le téléphone (même réseau Wi-Fi que le serveur).
 * Utilise le PORT défini dans server/.env (ou 3310 par défaut).
 */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const serverEnv = path.resolve(__dirname, "..", "server", ".env");

const readPort = () => {
  try {
    const content = fs.readFileSync(serverEnv, "utf8");
    const match = content.match(/^\s*PORT\s*=\s*(\d+)/m);
    if (match) return Number(match[1]);
    const httpsMatch = content.match(/^\s*HTTPS_ENABLED\s*=\s*(true|1|oui|yes)/im);
    return { port: 3310, https: Boolean(httpsMatch) };
  } catch {
    return 3310;
  }
};

const port = typeof readPort() === "number" ? readPort() : readPort().port;
const httpsEnabled = fs.existsSync(serverEnv)
  ? /^\s*HTTPS_ENABLED\s*=\s*(true|1|oui|yes)/im.test(fs.readFileSync(serverEnv, "utf8"))
  : false;
const scheme = httpsEnabled ? "https" : "http";

const addresses = [];
for (const [name, list] of Object.entries(os.networkInterfaces())) {
  for (const address of list || []) {
    if (address.family === "IPv4" && !address.internal) {
      addresses.push({ name, ip: address.address });
    }
  }
}

console.log(`\nCapture Produits — accès réseau (${scheme})\n`);
console.log(`  Serveur local : ${scheme}://localhost:${port}`);
for (const { name, ip } of addresses) {
  console.log(`  Téléphone     : ${scheme}://${ip}:${port}   (${name})`);
}
if (addresses.length === 0) {
  console.log("  Aucune interface IPv4 externe détectée : vérifie ta connexion Wi-Fi.");
}
console.log(
  "\nLe téléphone doit être sur le MÊME réseau Wi-Fi que ce serveur." +
    "\nSi la page ne s'ouvre pas, autorise le port dans le pare-feu Windows.\n",
);
