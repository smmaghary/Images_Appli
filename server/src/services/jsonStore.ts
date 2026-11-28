import fs from "node:fs/promises";
import path from "node:path";

/**
 * Petit magasin JSON persistant (une collection = un fichier).
 * - Écriture atomique : fichier temporaire puis rename (jamais de fichier tronqué).
 * - Sérialisation des écritures par fichier (file d'attente) pour éviter les corruptions
 *   quand deux requêtes écrivent en même temps.
 */
export class JsonStore<T> {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly filePath: string,
    private readonly fallback: () => T,
  ) {}

  async read(): Promise<T> {
    try {
      const content = await fs.readFile(this.filePath, "utf8");
      if (!content.trim()) return this.fallback();
      return JSON.parse(content) as T;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return this.fallback();
      // Fichier corrompu : on ne casse pas l'app, on repart d'une base vide.
      return this.fallback();
    }
  }

  async write(value: T): Promise<T> {
    const task = this.queue.then(async () => {
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
      await fs.rename(tmp, this.filePath);
      return value;
    });
    this.queue = task.catch(() => undefined);
    return task;
  }

  /** Lecture + transformation + écriture, sérialisées. */
  async update(mutator: (current: T) => T | Promise<T>): Promise<T> {
    const task = this.queue.then(async () => {
      const current = await this.read();
      const next = await mutator(current);
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(tmp, `${JSON.stringify(next, null, 2)}\n`, "utf8");
      await fs.rename(tmp, this.filePath);
      return next;
    });
    this.queue = task.catch(() => undefined);
    return task;
  }
}

export const fileExists = async (target: string): Promise<boolean> => {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
};

/** Vérifie qu'un dossier existe et qu'on peut y écrire réellement. */
export const isWritableDir = async (target: string): Promise<boolean> => {
  try {
    const stat = await fs.stat(target);
    if (!stat.isDirectory()) return false;
    const probe = path.join(target, `.write-probe-${process.pid}-${Date.now()}`);
    await fs.writeFile(probe, "ok", "utf8");
    await fs.unlink(probe);
    return true;
  } catch {
    return false;
  }
};
