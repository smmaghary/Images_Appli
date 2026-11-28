import type {
  BgModelInfo,
  CutoutResult,
  ImageRecord,
  ProductRecord,
  Rect,
  SaveImageMeta,
  SystemStatus,
} from "../types";

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/u, "");

export const apiUrl = (path: string): string => `${BASE_URL}${path}`;

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

const readError = async (response: Response): Promise<ApiError> => {
  let message = `${response.status} ${response.statusText}`;
  let details: unknown;
  try {
    const body = await response.json();
    if (body?.error) message = body.error;
    details = body?.details;
  } catch {
    // Réponse non JSON (proxy en erreur, etc.) : on garde le statut.
  }
  return new ApiError(response.status, message, details);
};

const getJson = async <T>(path: string): Promise<T> => {
  const response = await fetch(apiUrl(path), { headers: { Accept: "application/json" } });
  if (!response.ok) throw await readError(response);
  return (await response.json()) as T;
};

export const api = {
  async status(): Promise<SystemStatus> {
    return getJson<SystemStatus>("/api/system/status");
  },

  async products(query?: string): Promise<ProductRecord[]> {
    const search = query ? `?q=${encodeURIComponent(query)}` : "";
    return getJson<ProductRecord[]>(`/api/products${search}`);
  },

  async product(code: string): Promise<ProductRecord | null> {
    const response = await fetch(apiUrl(`/api/products/${encodeURIComponent(code)}`));
    if (response.status === 404) return null;
    if (!response.ok) throw await readError(response);
    return (await response.json()) as ProductRecord;
  },

  async history(params: {
    limit?: number;
    offset?: number;
    code?: string;
    q?: string;
  }): Promise<{ items: ImageRecord[]; total: number; limit: number; offset: number }> {
    const search = new URLSearchParams();
    if (params.limit) search.set("limit", String(params.limit));
    if (params.offset) search.set("offset", String(params.offset));
    if (params.code) search.set("code", params.code);
    if (params.q) search.set("q", params.q);
    const suffix = search.toString() ? `?${search.toString()}` : "";
    return getJson(`/api/images${suffix}`);
  },

  async deleteImage(id: string, deleteFile = true): Promise<void> {
    const response = await fetch(
      apiUrl(`/api/images/${encodeURIComponent(id)}?deleteFile=${deleteFile ? "1" : "0"}`),
      { method: "DELETE" },
    );
    if (!response.ok) throw await readError(response);
  },

  imageFileUrl(id: string): string {
    return apiUrl(`/api/images/${encodeURIComponent(id)}/file`);
  },

  imageDownloadUrl(id: string): string {
    return apiUrl(`/api/images/${encodeURIComponent(id)}/file?download=1`);
  },

  async models(): Promise<{ active: string; models: BgModelInfo[] }> {
    return getJson("/api/background/models");
  },

  async clearBgCache(): Promise<{ removed: number }> {
    const response = await fetch(apiUrl("/api/system/bg-cache"), { method: "DELETE" });
    if (!response.ok) throw await readError(response);
    return (await response.json()) as { removed: number };
  },

  /** Envoie l'image au serveur et récupère le PNG détouré (alpha). */
  async removeBackground(blob: Blob, zone?: Rect | null): Promise<CutoutResult> {
    const form = new FormData();
    form.append("image", blob, "photo.jpg");
    if (zone) form.append("zone", JSON.stringify(zone));

    const response = await fetch(apiUrl("/api/background/remove"), {
      method: "POST",
      body: form,
    });
    if (!response.ok) throw await readError(response);

    const cutout = await response.blob();
    return {
      blob: cutout,
      width: Number(response.headers.get("X-Bg-Width") ?? 0),
      height: Number(response.headers.get("X-Bg-Height") ?? 0),
      model: response.headers.get("X-Bg-Model") ?? "unknown",
      durationMs: Number(response.headers.get("X-Bg-Duration-Ms") ?? 0),
      cached: response.headers.get("X-Bg-Cached") === "1",
    };
  },

  /** Enregistre l'image finale (déjà composée) + ses métadonnées. */
  async saveImage(blob: Blob, meta: SaveImageMeta): Promise<ImageRecord> {
    const form = new FormData();
    const extension = meta.format === "jpeg" ? "jpg" : meta.format;
    form.append("image", blob, `final.${extension}`);
    form.append("meta", JSON.stringify(meta));

    const response = await fetch(apiUrl("/api/images"), { method: "POST", body: form });
    if (!response.ok) throw await readError(response);
    return (await response.json()) as ImageRecord;
  },
};
