import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CameraCapture from "../../components/capture/CameraCapture";
import CropStage from "../../components/capture/CropStage";
import {
  BackgroundPanel,
  CutoutPanel,
  OutputPanel,
  TextOptionsPanel,
} from "../../components/editor/EditorPanels";
import ProductCodeField from "../../components/editor/ProductCodeField";
import ZoneSelector from "../../components/editor/ZoneSelector";
import { useSystemStatus } from "../../hooks/useSystemStatus";
import { ApiError, api } from "../../lib/api";
import { formatBytes } from "../../lib/format";
import {
  composeFinalImage,
  cropToBlob,
  findContentBoundingBox,
  loadBitmap,
} from "../../lib/imageProcessing";
import type {
  BackgroundMode,
  CutoutMode,
  CutoutResult,
  ImageRecord,
  OutputFormat,
  Rect,
  SaveImageMeta,
  TextOptions,
} from "../../types";
import "./CapturePage.css";

/** Résolution maximale envoyée au serveur (les modèles travaillent bien en dessous). */
const CLIENT_MAX_UPLOAD = 2400;

const DEFAULT_TEXT: TextOptions = {
  value: "",
  color: "#111111",
  position: "bottom-center",
  fontSizePct: 7,
  includeCode: false,
};

type Stage = "capture" | "crop" | "edit";

type SourceImage = { blob: Blob; url: string; width: number; height: number };
type CroppedImage = { blob: Blob; width: number; height: number };
type Preview = { url: string; blob: Blob; width: number; height: number };

const errorMessage = (error: unknown): string =>
  error instanceof ApiError
    ? error.message
    : error instanceof Error
      ? error.message
      : "Une erreur inattendue est survenue";

const CapturePage = () => {
  const queryClient = useQueryClient();
  const { data: status } = useSystemStatus();

  const [stage, setStage] = useState<Stage>("capture");
  const [source, setSource] = useState<SourceImage | null>(null);
  const [sourceBitmap, setSourceBitmap] = useState<ImageBitmap | null>(null);
  const [cropped, setCropped] = useState<CroppedImage | null>(null);
  const [cropRect, setCropRect] = useState<Rect | null>(null);
  const [croppedUrl, setCroppedUrl] = useState<string | null>(null);

  const [cutout, setCutout] = useState<CutoutResult | null>(null);
  const [cutoutMode, setCutoutMode] = useState<CutoutMode>("none");
  const [cutoutBusy, setCutoutBusy] = useState(false);
  const [zone, setZone] = useState<Rect | null>(null);
  const [trimRect, setTrimRect] = useState<Rect | null>(null);

  const [baseBitmap, setBaseBitmap] = useState<ImageBitmap | null>(null);
  const [composing, setComposing] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);

  const [bgMode, setBgMode] = useState<BackgroundMode>("original");
  const [customColor, setCustomColor] = useState("#ffffff");
  const [text, setText] = useState<TextOptions>(DEFAULT_TEXT);
  const [format, setFormat] = useState<OutputFormat>("png");
  const [quality, setQuality] = useState(92);
  const [square, setSquare] = useState(false);
  const [maxSize, setMaxSize] = useState(status?.output.maxSize ?? 1600);

  const [code, setCode] = useState("");
  const [productName, setProductName] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<ImageRecord | null>(null);

  const previewRef = useRef<Preview | null>(null);
  const composeToken = useRef(0);

  useEffect(() => {
    previewRef.current = preview;
  }, [preview]);

  useEffect(() => {
    if (status?.output.maxSize) setMaxSize(status.output.maxSize);
  }, [status?.output.maxSize]);

  /* ---------- 1. capture ---------- */

  const handleCapture = async (blob: Blob) => {
    setError(null);
    try {
      const bitmap = await loadBitmap(blob);
      const url = URL.createObjectURL(blob);
      setSource({ blob, url, width: bitmap.width, height: bitmap.height });
      setSourceBitmap(bitmap);
      setCropped(null);
      setCroppedUrl(null);
      setCutout(null);
      setCutoutMode("none");
      setZone(null);
      setTrimRect(null);
      setSaved(null);
      setStage("crop");
    } catch (captureError) {
      setError(`Image illisible : ${errorMessage(captureError)}`);
    }
  };

  /* ---------- 2. recadrage ---------- */

  const handleCropValidate = async (area: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) => {
    if (!sourceBitmap) return;
    try {
      setError(null);
      const result = await cropToBlob(sourceBitmap, area, CLIENT_MAX_UPLOAD);
      const url = URL.createObjectURL(result.blob);
      setCropped({ blob: result.blob, width: result.width, height: result.height });
      setCropRect(result.rect);
      setCroppedUrl(url);
      setCutout(null);
      setCutoutMode("none");
      setTrimRect(null);
      setBgMode("original");
      setStage("edit");
    } catch (cropError) {
      setError(`Recadrage impossible : ${errorMessage(cropError)}`);
    }
  };

  /* ---------- 3. détourage ---------- */

  const runCutout = useCallback(
    async (mode: "auto" | "zone") => {
      if (!cropped) return;
      if (mode === "zone" && !zone) {
        setError("Encadre d'abord le produit sur l'image pour définir la zone.");
        return;
      }
      setCutoutBusy(true);
      setError(null);
      try {
        const result = await api.removeBackground(cropped.blob, mode === "zone" ? zone : null);
        setCutout(result);
        setCutoutMode(mode);
        setTrimRect(null);
        setBgMode((current) => (current === "original" ? "white" : current));
      } catch (cutoutError) {
        setError(errorMessage(cutoutError));
      } finally {
        setCutoutBusy(false);
      }
    },
    [cropped, zone],
  );

  const handleCutoutMode = (mode: CutoutMode) => {
    setError(null);
    if (mode === "none") {
      setCutout(null);
      setCutoutMode("none");
      setTrimRect(null);
      setBgMode("original");
      return;
    }
    if (mode === "zone") {
      setCutoutMode("zone");
      if (zone) void runCutout("zone");
      return;
    }
    void runCutout("auto");
  };

  /* ---------- image de base pour l'aperçu ---------- */

  const baseBlob = cutout?.blob ?? cropped?.blob ?? null;

  useEffect(() => {
    if (!baseBlob) {
      setBaseBitmap(null);
      return;
    }
    let cancelled = false;
    void loadBitmap(baseBlob).then((bitmap) => {
      if (cancelled) {
        bitmap.close();
        return;
      }
      setBaseBitmap(bitmap);
    });
    return () => {
      cancelled = true;
    };
  }, [baseBlob]);

  const cutoutApplied = Boolean(cutout);
  const effectiveBackground: BackgroundMode = cutoutApplied ? bgMode : "original";
  const effectiveFormat: OutputFormat =
    effectiveBackground === "transparent" && format === "jpeg" ? "png" : format;

  useEffect(() => {
    if (effectiveBackground === "transparent" && format === "jpeg") setFormat("png");
  }, [effectiveBackground, format]);

  /* ---------- composition de l'aperçu (= fichier final) ---------- */

  useEffect(() => {
    if (!baseBitmap) {
      if (previewRef.current) {
        URL.revokeObjectURL(previewRef.current.url);
        setPreview(null);
      }
      return;
    }

    const timer = setTimeout(() => {
      const token = ++composeToken.current;
      setComposing(true);
      void composeFinalImage({
        base: baseBitmap,
        sourceRect: trimRect,
        background: effectiveBackground,
        backgroundColor: effectiveBackground === "white" ? customColor : undefined,
        format: effectiveFormat,
        quality,
        square,
        maxSize,
        text,
        code,
      })
        .then((result) => {
          if (token !== composeToken.current) return;
          const url = URL.createObjectURL(result.blob);
          if (previewRef.current) URL.revokeObjectURL(previewRef.current.url);
          setPreview({ url, blob: result.blob, width: result.width, height: result.height });
        })
        .catch((composeError) => setError(`Aperçu impossible : ${errorMessage(composeError)}`))
        .finally(() => {
          if (token === composeToken.current) setComposing(false);
        });
    }, 150);

    return () => clearTimeout(timer);
  }, [
    baseBitmap,
    trimRect,
    effectiveBackground,
    effectiveFormat,
    customColor,
    quality,
    square,
    maxSize,
    text,
    code,
  ]);

  /* ---------- recadrage auto sur le produit ---------- */

  const handleAutoTrim = async () => {
    if (!baseBitmap) return;
    setError(null);
    const box = await findContentBoundingBox(baseBitmap);
    if (!box) {
      setError("Aucun contour de produit détecté : le détourage est peut-être vide.");
      return;
    }
    setTrimRect(box);
  };

  /* ---------- enregistrement ---------- */

  const destinationHint = useMemo(() => {
    const dir = status?.output.dir;
    if (!dir) return "Dossier de destination non configuré (server/.env → OUTPUT_DIR)";
    const stem = (code.trim() || "produit").replace(/[<>:"/\\|?*]/gu, "-").replace(/\s+/gu, "_");
    const extension = effectiveFormat === "jpeg" ? "jpg" : effectiveFormat;
    return `${dir}\\${stem}.${extension}`;
  }, [status?.output.dir, code, effectiveFormat]);

  const handleSave = async () => {
    if (!preview) return;
    if (!code.trim()) {
      setError("Renseigne le code produit avant d'enregistrer.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const meta: SaveImageMeta = {
        code: code.trim(),
        productName: productName.trim(),
        notes: "",
        format: effectiveFormat,
        quality,
        background: {
          mode: effectiveBackground,
          ...(effectiveBackground === "white" ? { color: customColor } : {}),
        },
        cutout: {
          mode: cutoutMode,
          zone: cutoutMode === "zone" ? zone : null,
          ...(cutout ? { model: cutout.model, durationMs: cutout.durationMs } : {}),
        },
        text,
        canvas: { width: preview.width, height: preview.height, square, maxSize },
        ...(source && cropped
          ? {
              source: {
                originalWidth: source.width,
                originalHeight: source.height,
                croppedWidth: cropped.width,
                croppedHeight: cropped.height,
                crop: cropRect,
              },
            }
          : {}),
      };

      const record = await api.saveImage(preview.blob, meta);
      setSaved(record);
      void queryClient.invalidateQueries({ queryKey: ["history"] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
      void queryClient.invalidateQueries({ queryKey: ["system", "status"] });
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  /* ---------- réinitialisations ---------- */

  const resetImage = (keepCode: boolean) => {
    if (source) URL.revokeObjectURL(source.url);
    if (croppedUrl) URL.revokeObjectURL(croppedUrl);
    if (previewRef.current) URL.revokeObjectURL(previewRef.current.url);
    setPreview(null);
    setSource(null);
    setSourceBitmap(null);
    setCropped(null);
    setCroppedUrl(null);
    setCropRect(null);
    setCutout(null);
    setCutoutMode("none");
    setCutoutBusy(false);
    setZone(null);
    setTrimRect(null);
    setBaseBitmap(null);
    setBgMode("original");
    setText(DEFAULT_TEXT);
    setFormat("png");
    setSquare(false);
    setSaved(null);
    setError(null);
    setStage("capture");
    if (!keepCode) {
      setCode("");
      setProductName("");
    }
  };

  /* ---------- rendu ---------- */

  if (saved) {
    return (
      <div className="capture-page">
        <section className="card saved-card">
          <span className="saved-icon">✅</span>
          <h2>Image enregistrée</h2>
          <p className="saved-filename">{saved.filename}</p>
          <dl className="saved-meta">
            <div>
              <dt>Code</dt>
              <dd>{saved.code}</dd>
            </div>
            <div>
              <dt>Dimensions</dt>
              <dd>
                {saved.width} × {saved.height} px
              </dd>
            </div>
            <div>
              <dt>Poids</dt>
              <dd>{formatBytes(saved.bytes)}</dd>
            </div>
            <div>
              <dt>Format</dt>
              <dd>{saved.format.toUpperCase()}</dd>
            </div>
          </dl>
          <p className="saved-path">{saved.absolutePath}</p>
          <div className="saved-actions">
            <button type="button" className="btn btn-primary" onClick={() => resetImage(true)}>
              📷 Nouvelle photo (même code)
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => resetImage(false)}>
              Autre produit
            </button>
            <a className="btn btn-ghost" href={api.imageDownloadUrl(saved.id)} download>
              ⤓ Télécharger
            </a>
          </div>
        </section>
      </div>
    );
  }

  if (stage === "capture" || !source) {
    return (
      <div className="capture-page">
        {error ? <p className="notice error">{error}</p> : null}
        <section className="card">
          <header className="section-head">
            <h2>Prendre la photo du produit</h2>
            <p>
              Cadre le produit sur un fond uni. Tu pourras le recadrer, retirer l'arrière-plan,
              écrire un texte et choisir le fond juste après.
            </p>
          </header>
          <CameraCapture onCapture={(blob) => void handleCapture(blob)} />
        </section>
      </div>
    );
  }

  if (stage === "crop" || !cropped) {
    return (
      <div className="capture-page">
        {error ? <p className="notice error">{error}</p> : null}
        <CropStage
          imageUrl={source.url}
          imageWidth={source.width}
          imageHeight={source.height}
          onValidate={(area) => void handleCropValidate(area)}
          onRetake={() => resetImage(true)}
        />
      </div>
    );
  }

  return (
    <div className="capture-page">
      {error ? <p className="notice error">{error}</p> : null}

      <section className="preview-card">
        <div className="preview-surface checker">
          {preview ? (
            <img src={preview.url} alt="Aperçu du résultat" />
          ) : (
            <div className="preview-empty">Préparation de l'aperçu…</div>
          )}
          {cutoutBusy || (composing && !preview) ? (
            <div className="busy-overlay">
              <span className="spinner spinner-lg" />
              <span>{cutoutBusy ? "Détourage en cours…" : "Mise à jour de l'aperçu…"}</span>
              {cutoutBusy ? <small>Cela peut prendre quelques secondes sur CPU</small> : null}
            </div>
          ) : null}
        </div>

        <div className="preview-meta">
          <span className="preview-meta-sizes">
            {preview ? `${preview.width} × ${preview.height} px` : "—"} ·{" "}
            {preview ? formatBytes(preview.blob.size) : "—"} · {effectiveFormat.toUpperCase()}
          </span>
          {cutout ? (
            <span className="preview-meta-cutout">
              {cutout.model} · {cutout.durationMs} ms
              {cutout.cached ? " (cache)" : ""}
            </span>
          ) : null}
        </div>
      </section>

      <div className="preview-actions">
        {cutout ? (
          <button type="button" className="chip" onClick={() => void handleAutoTrim()}>
            ✂️ Recadrer sur le produit
          </button>
        ) : null}
        {trimRect ? (
          <button type="button" className="chip" onClick={() => setTrimRect(null)}>
            ↺ Cadre complet
          </button>
        ) : null}
        <button type="button" className="chip" onClick={() => setStage("crop")}>
          ↺ Recadrer la photo
        </button>
      </div>

      <ProductCodeField
        code={code}
        name={productName}
        onChange={(patch) => {
          if (patch.code !== undefined) setCode(patch.code);
          if (patch.name !== undefined) setProductName(patch.name);
        }}
      />

      <CutoutPanel
        mode={cutoutMode}
        cutoutApplied={cutoutApplied}
        hasZone={Boolean(zone)}
        busy={cutoutBusy}
        onSelect={handleCutoutMode}
        onRecalculate={() => void runCutout(cutoutMode === "zone" ? "zone" : "auto")}
      />

      {cutoutMode === "zone" && croppedUrl ? (
        <section className="card">
          <header className="section-head">
            <h2>Zone à détourer</h2>
            <p>Encadre le produit : le modèle ne travaillera que dans ce cadre.</p>
          </header>
          <ZoneSelector
            imageUrl={croppedUrl}
            imageWidth={cropped.width}
            imageHeight={cropped.height}
            zone={zone}
            onChange={setZone}
          />
          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={!zone || cutoutBusy}
            onClick={() => void runCutout("zone")}
          >
            ✨ Détourer cette zone
          </button>
        </section>
      ) : null}

      <BackgroundPanel
        mode={effectiveBackground}
        customColor={customColor}
        cutoutApplied={cutoutApplied}
        onChange={(mode, color) => {
          setBgMode(mode);
          if (color) setCustomColor(color);
        }}
      />

      <TextOptionsPanel
        value={text}
        code={code.trim()}
        onChange={(patch) => setText((current) => ({ ...current, ...patch }))}
      />

      <OutputPanel
        format={effectiveFormat}
        quality={quality}
        square={square}
        maxSize={maxSize}
        transparentBackground={effectiveBackground === "transparent"}
        onChange={(patch) => {
          if (patch.format) setFormat(patch.format);
          if (patch.quality !== undefined) setQuality(patch.quality);
          if (patch.square !== undefined) setSquare(patch.square);
          if (patch.maxSize !== undefined) setMaxSize(patch.maxSize);
        }}
      />

      <div className="save-bar">
        <p className="save-bar-hint">{destinationHint}</p>
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={() => void handleSave()}
          disabled={saving || !preview || cutoutBusy}
        >
          {saving ? <span className="spinner" /> : <span>💾</span>}
          {saving ? "Enregistrement…" : "Enregistrer l'image"}
        </button>
      </div>
    </div>
  );
};

export default CapturePage;
