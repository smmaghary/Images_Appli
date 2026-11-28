import { useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import "./CropStage.css";

type Props = {
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  onValidate: (areaPixels: Area) => void;
  onRetake: () => void;
  busy?: boolean;
};

const PRESETS = [
  { id: "original", label: "Original" },
  { id: "square", label: "Carré 1:1" },
  { id: "landscape", label: "4:3" },
  { id: "portrait", label: "3:4" },
] as const;

type PresetId = (typeof PRESETS)[number]["id"];

/**
 * Étape 1 du flux : cadrage de la photo (zoom + format). Le recadrage est appliqué
 * côté client, la photo recadrée est ensuite envoyée au serveur pour le détourage.
 */
const CropStage = ({ imageUrl, imageWidth, imageHeight, onValidate, onRetake, busy }: Props) => {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [preset, setPreset] = useState<PresetId>("original");
  const [areaPixels, setAreaPixels] = useState<Area | null>(null);

  const imageAspect = imageWidth / imageHeight;
  const aspect =
    preset === "square"
      ? 1
      : preset === "landscape"
        ? 4 / 3
        : preset === "portrait"
          ? 3 / 4
          : imageAspect;

  return (
    <section className="crop-stage-wrap">
      <header className="section-head">
        <h2>1. Recadrer la photo</h2>
        <p>Ajuste le cadre sur le produit : ce cadre sera l'image finale.</p>
      </header>

      <div className="crop-stage">
        <Cropper
          image={imageUrl}
          crop={crop}
          zoom={zoom}
          aspect={aspect}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={(_area, pixels) => setAreaPixels(pixels)}
          objectFit="contain"
          showGrid
          restrictPosition
          zoomWithScroll
        />
      </div>

      <div className="crop-presets">
        {PRESETS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`chip${preset === item.id ? " active" : ""}`}
            onClick={() => setPreset(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <label className="field">
        <span className="field-label">
          Zoom <strong>{zoom.toFixed(1)}×</strong>
        </span>
        <input
          type="range"
          min={1}
          max={4}
          step={0.05}
          value={zoom}
          onChange={(event) => setZoom(Number(event.target.value))}
        />
      </label>

      <div className="row-actions">
        <button type="button" className="btn btn-ghost" onClick={onRetake} disabled={busy}>
          ← Reprendre
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => areaPixels && onValidate(areaPixels)}
          disabled={!areaPixels || busy}
        >
          Valider le cadrage →
        </button>
      </div>
    </section>
  );
};

export default CropStage;
