/**
 * Génère un certificat HTTPS auto-signé couvrant localhost + toutes les IP du réseau local.
 * Utile pour la caméra « live » dans le navigateur du téléphone (contexte sécurisé obligatoire).
 *
 *   npm run cert           → crée ../certs/server.key + ../certs/server.crt
 *
 * Ensuite, dans server/.env : HTTPS_ENABLED=true puis redémarre le serveur.
 * Sur le téléphone, accepte une fois l'avertissement « certificat non approuvé ».
 * Note : si l'IP du serveur change, régénère le certificat.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import selfsigned from "selfsigned";
import { env } from "../src/config/env";

type AltName = { type: 2; value: string } | { type: 7; ip: string };

const ipv4 = (): string[] => {
  const found: string[] = ["127.0.0.1"];
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === "IPv4" && !address.internal) found.push(address.address);
    }
  }
  return [...new Set(found)];
};

const main = async (): Promise<void> => {
  const altNames: AltName[] = [
    { type: 2, value: "localhost" },
    { type: 2, value: os.hostname() },
    ...ipv4().map((ip) => ({ type: 7 as const, ip })),
  ];

  console.log("Génération du certificat auto-signé pour :");
  for (const alt of altNames) {
    console.log(`  - ${alt.type === 2 ? alt.value : alt.ip}`);
  }

  // selfsigned 5.x : génération asynchrone (Promise).
  const pems = await selfsigned.generate(
    [{ name: "commonName", value: "capture-produits.local" }],
    {
      days: 3650,
      keySize: 2048,
      algorithm: "sha256",
      extensions: [{ name: "subjectAltName", altNames }],
    },
  );

  if (!pems?.private || !pems?.cert) {
    throw new Error("La génération du certificat n'a rien renvoyé (API selfsigned inattendue)");
  }

  await fs.mkdir(path.dirname(env.https.keyPath), { recursive: true });
  await fs.writeFile(env.https.keyPath, pems.private, "utf8");
  await fs.writeFile(env.https.certPath, pems.cert, "utf8");

  console.log(`\n✔ Clé   : ${env.https.keyPath}`);
  console.log(`✔ Cert  : ${env.https.certPath}`);
  console.log("\nActive l'HTTPS dans server/.env :");
  console.log("  HTTPS_ENABLED=true");
  console.log(`\nPuis relance le serveur et ouvre https://<IP-du-serveur>:${env.port}`);
};

main().catch((error) => {
  console.error(`✖ ${(error as Error).message}`);
  process.exit(1);
});
