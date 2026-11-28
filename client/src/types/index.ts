export type Rect = { x: number; y: number; width: number; height: number };

export type BackgroundMode = "original" | "white" | "black" | "transparent";
export type CutoutMode = "none" | "auto" | "zone";
export type OutputFormat = "png" | "jpeg" | "webp";
export type TextPosition =
  | "top-left"
  | "top-center"
  | "top-right"
  | "center"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export type TextOptions = {
  value: string;
  color: string;
  position: TextPosition;
  fontSizePct: number;
  includeCode: boolean;
};

export type SaveImageMeta = {
  code: string;
  productName?: string;
  notes?: string;
  format: OutputFormat;
  quality: number;
  background: { mode: BackgroundMode; color?: string };
  cutout: { mode: CutoutMode; zone: Rect | null; model?: string; durationMs?: number };
  text: TextOptions;
  canvas?: { width: number; height: number; square: boolean; maxSize: number };
  source?: {
    originalWidth: number;
    originalHeight: number;
    croppedWidth: number;
    croppedHeight: number;
    crop: Rect | null;
  };
};

export type ImageRecord = {
  id: string;
  code: string;
  productName: string;
  notes: string;
  filename: string;
  relativePath: string;
  absolutePath: string;
  format: OutputFormat;
  bytes: number;
  width: number;
  height: number;
  formatBeforeNormalize: string;
  background: { mode: BackgroundMode; color?: string };
  cutout: { mode: CutoutMode; zone: Rect | null; model?: string; durationMs?: number };
  text: TextOptions;
  createdAt: string;
};

export type ProductRecord = {
  code: string;
  name: string;
  usageCount: number;
  firstSeenAt: string;
  lastUsedAt: string;
  lastSettings?: {
    format: OutputFormat;
    backgroundMode: BackgroundMode;
    cutoutMode: CutoutMode;
    textColor: string;
    textPosition: TextPosition;
    fontSizePct: number;
  };
};

export type BgModelStatus = {
  model: string;
  label: string;
  hint: string;
  ready: boolean;
  filePath: string;
  fileSizeMb: number | null;
  inputSize: number;
  error: string | null;
};

export type SystemStatus = {
  version: string;
  node: string;
  platform: string;
  now: string;
  uptimeSec: number;
  apiBase: string;
  access: {
    port: number;
    host: string;
    httpsEnabled: boolean;
    urls: string[];
    liveCameraAvailable: boolean;
  };
  output: {
    configured: boolean;
    dir: string | null;
    rawDir: string;
    exists: boolean;
    writable: boolean;
    maxSize: number;
    clientDist: boolean;
  };
  bg: BgModelStatus;
  data: { dir: string; images: number; products: number };
  limits: { uploadMaxMb: number };
};

export type BgModelInfo = {
  name: string;
  file: string;
  label: string;
  hint: string;
  inputSize: number;
  installed: boolean;
  sizeMb: number | null;
  active: boolean;
};

export type CutoutResult = {
  blob: Blob;
  width: number;
  height: number;
  model: string;
  durationMs: number;
  cached: boolean;
};
