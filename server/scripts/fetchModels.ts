/**
 * Télécharge les modèles ONNX de détourage dans server/models/.
 * À lancer une seule fois (avec connexion) : l'application fonctionne ensuite 100 % hors-ligne.
 *
 *   npm run models:fetch                 → modèle par défaut (u2net)
 *   npm run models:fetch -- silueta      → un modèle précis
 *   npm run models:fetch -- --all        → tous les modèles disponibles
 */
import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../src/config/env";
import { MODEL_SPECS } from "../src/services/backgroundModel";

const RELEASE_BASE = "https://github.com/danielgatis/rembg/releases/download/v0.0.0";

const formatMb = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;

const download = async (file: string): Promise<void> => {
  const url = `${RELEASE_BASE}/${file}`;
  const destination = path.join(env.bg.modelDir, file);

  try {
    const stat = await fs.stat(destination);
    if (stat.size > 1024 * 1024) {
      console.log(`✔ ${file} déjà présent (${formatMb(stat.size)})`);
      return;
    }
  } catch {
    // absent : on télécharge
  }

  console.log(`↓ Téléchargement de ${file} …`);
  const started = Date.now();
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok || !response.body) {
    throw new Error(`Échec du téléchargement (${response.status} ${response.statusText}) : ${url}`);
  }

  await fs.mkdir(env.bg.modelDir, { recursive: true });
  const buffer = Buffer.from(await response.arrayBuffer());
  const tmp = `${destination}.part`;
  await fs.writeFile(tmp, buffer);
  await fs.rename(tmp, destination);

  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`✔ ${file} (${formatMb(buffer.length)} en ${seconds} s) → ${destination}`);
};

const main = async (): Promise<void> => {
  const args = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
  const flags = process.argv.slice(2).filter((arg) => arg.startsWith("--"));

  let targets: string[];
  if (flags.includes("--all")) {
    targets = Object.keys(MODEL_SPECS);
  } else if (args.length > 0) {
    targets = args;
  } else {
    targets = [env.bg.model];
  }

  const unknown = targets.filter((name) => !(name in MODEL_SPECS));
  if (unknown.length > 0) {
    console.error(
      `Modèle(s) inconnu(s) : ${unknown.join(", ")}\nDisponibles : ${Object.keys(MODEL_SPECS).join(", ")}`,
    );
    process.exitCode = 1;
    return;
  }

  console.log(`Dossier des modèles : ${env.bg.modelDir}`);
  for (const name of targets) {
    await download(MODEL_SPECS[name].file);
  }
  console.log(
    `\nTerminé. Modèle actif (BG_MODEL dans server/.env) : ${env.bg.model}.\nL'application ne nécessite plus aucune connexion internet.`,
  );
};

main().catch((error) => {
  console.error(`\n✖ ${(error as Error).message}`);
  process.exit(1);
});
