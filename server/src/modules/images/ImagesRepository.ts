import crypto from "node:crypto";
import path from "node:path";
import { env } from "../../config/env";
import { JsonStore } from "../../services/jsonStore";
import type { ImageRecord } from "../../types";

type ImagesFile = { images: ImageRecord[] };

export type BrowseImagesOptions = {
  limit?: number;
  offset?: number;
  code?: string;
  query?: string;
};

class ImagesRepository {
  private readonly store = new JsonStore<ImagesFile>(path.join(env.dataDir, "images.json"), () => ({
    images: [],
  }));

  async readAll(): Promise<ImageRecord[]> {
    const data = await this.store.read();
    return Array.isArray(data.images) ? data.images : [];
  }

  /** Les plus récentes d'abord. */
  async browse(options: BrowseImagesOptions = {}): Promise<{
    items: ImageRecord[];
    total: number;
    limit: number;
    offset: number;
  }> {
    const limit = Math.min(Math.max(options.limit ?? 40, 1), 200);
    const offset = Math.max(options.offset ?? 0, 0);
    const code = options.code?.trim().toLowerCase();
    const query = options.query?.trim().toLowerCase();

    let items = await this.readAll();
    items = items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    if (code) {
      items = items.filter((item) => item.code.toLowerCase() === code);
    }
    if (query) {
      items = items.filter(
        (item) =>
          item.code.toLowerCase().includes(query) ||
          item.productName.toLowerCase().includes(query) ||
          item.filename.toLowerCase().includes(query),
      );
    }

    return {
      items: items.slice(offset, offset + limit),
      total: items.length,
      limit,
      offset,
    };
  }

  async read(id: string): Promise<ImageRecord | null> {
    const items = await this.readAll();
    return items.find((item) => item.id === id) ?? null;
  }

  async add(record: Omit<ImageRecord, "id"> & { id?: string }): Promise<ImageRecord> {
    const providedId = typeof record.id === "string" ? record.id.trim() : "";
    const stored: ImageRecord = {
      ...record,
      id: providedId || crypto.randomUUID(),
    };
    await this.store.update((current) => ({
      images: [stored, ...(current.images ?? [])].slice(0, 20000),
    }));
    return stored;
  }

  async destroy(id: string): Promise<ImageRecord | null> {
    const items = await this.readAll();
    const found = items.find((item) => item.id === id) ?? null;
    if (!found) return null;
    await this.store.update((current) => ({
      images: (current.images ?? []).filter((item) => item.id !== id),
    }));
    return found;
  }

  async count(): Promise<number> {
    return (await this.readAll()).length;
  }
}

const imagesRepository = new ImagesRepository();
export default imagesRepository;
