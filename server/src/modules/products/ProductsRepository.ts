import path from "node:path";
import { env } from "../../config/env";
import { JsonStore } from "../../services/jsonStore";
import type { ProductRecord, SaveImageMeta } from "../../types";

type ProductsFile = { products: ProductRecord[] };

class ProductsRepository {
  private readonly store = new JsonStore<ProductsFile>(
    path.join(env.dataDir, "products.json"),
    () => ({ products: [] }),
  );

  private async readAllRaw(): Promise<ProductRecord[]> {
    const data = await this.store.read();
    return Array.isArray(data.products) ? data.products : [];
  }

  /** Liste alphabétique, filtrable : sert d'autocomplétion pour le code produit. */
  async browse(query?: string, limit = 500): Promise<ProductRecord[]> {
    const all = await this.readAllRaw();
    const needle = query?.trim().toLowerCase();
    const filtered = needle
      ? all.filter(
          (product) =>
            product.code.toLowerCase().includes(needle) ||
            product.name.toLowerCase().includes(needle),
        )
      : all;
    return filtered
      .sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt))
      .slice(0, Math.min(Math.max(limit, 1), 2000));
  }

  async read(code: string): Promise<ProductRecord | null> {
    const all = await this.readAllRaw();
    const needle = code.trim().toLowerCase();
    return all.find((product) => product.code.toLowerCase() === needle) ?? null;
  }

  /** Créé ou met à jour le produit à chaque enregistrement d'image. */
  async upsertFromSave(meta: SaveImageMeta): Promise<ProductRecord> {
    const now = new Date().toISOString();
    let saved: ProductRecord | null = null;

    await this.store.update((current) => {
      const products = current.products ?? [];
      const index = products.findIndex(
        (product) => product.code.toLowerCase() === meta.code.trim().toLowerCase(),
      );

      const settings: ProductRecord["lastSettings"] = {
        format: meta.format,
        backgroundMode: meta.background.mode,
        cutoutMode: meta.cutout.mode,
        textColor: meta.text.color,
        textPosition: meta.text.position,
        fontSizePct: meta.text.fontSizePct,
      };

      if (index >= 0) {
        const existing = products[index];
        saved = {
          ...existing,
          name: meta.productName?.trim() ? meta.productName.trim() : existing.name,
          usageCount: existing.usageCount + 1,
          lastUsedAt: now,
          lastSettings: settings,
        };
        const next = [...products];
        next[index] = saved;
        return { products: next };
      }

      saved = {
        code: meta.code.trim(),
        name: meta.productName?.trim() ?? "",
        usageCount: 1,
        firstSeenAt: now,
        lastUsedAt: now,
        lastSettings: settings,
      };
      return { products: [...products, saved] };
    });

    if (!saved) throw new Error("Impossible d'enregistrer le produit");
    return saved;
  }

  /** Création/mise à jour manuelle (renommage d'un produit par exemple). */
  async upsert(code: string, name: string): Promise<ProductRecord> {
    const now = new Date().toISOString();
    let saved: ProductRecord | null = null;

    await this.store.update((current) => {
      const products = current.products ?? [];
      const index = products.findIndex(
        (product) => product.code.toLowerCase() === code.trim().toLowerCase(),
      );
      if (index >= 0) {
        const existing = products[index];
        saved = { ...existing, name: name.trim(), lastUsedAt: now };
        const next = [...products];
        next[index] = saved;
        return { products: next };
      }
      saved = {
        code: code.trim(),
        name: name.trim(),
        usageCount: 0,
        firstSeenAt: now,
        lastUsedAt: now,
      };
      return { products: [...products, saved] };
    });

    if (!saved) throw new Error("Impossible d'enregistrer le produit");
    return saved;
  }

  async count(): Promise<number> {
    return (await this.readAllRaw()).length;
  }
}

const productsRepository = new ProductsRepository();
export default productsRepository;
