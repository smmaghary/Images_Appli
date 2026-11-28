import { useCallback, useRef, useState } from "react";
import { containRect } from "../../lib/imageProcessing";
import type { Rect } from "../../types";
import "./ZoneSelector.css";

type Props = {
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  zone: Rect | null;
  onChange: (zone: Rect | null) => void;
};

/**
 * Sélection de la « zone produit » : l'utilisateur encadre le produit à la main pour
 * aider le modèle à l'identifier. Le serveur ne détoure alors que cette zone, puis
 * replace le résultat dans le cadre complet.
 */
const ZoneSelector = ({ imageUrl, imageWidth, imageHeight, zone, onChange }: Props) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [draft, setDraft] = useState<Rect | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);

  const toImageCoords = useCallback(
    (clientX: number, clientY: number) => {
      const container = containerRef.current;
      if (!container) return null;
      const bounds = container.getBoundingClientRect();
      const frame = containRect(bounds.width, bounds.height, imageWidth, imageHeight);
      const x = (clientX - bounds.left - frame.left) / frame.scale;
      const y = (clientY - bounds.top - frame.top) / frame.scale;
      return {
        x: Math.max(0, Math.min(x, imageWidth)),
        y: Math.max(0, Math.min(y, imageHeight)),
      };
    },
    [imageHeight, imageWidth],
  );

  const pointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = toImageCoords(event.clientX, event.clientY);
    if (!point) return;
    startRef.current = point;
    setDraft({ x: point.x, y: point.y, width: 0, height: 0 });
  };

  const pointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    if (!start) return;
    const point = toImageCoords(event.clientX, event.clientY);
    if (!point) return;
    setDraft({
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(point.x - start.x),
      height: Math.abs(point.y - start.y),
    });
  };

  const pointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = startRef.current;
    startRef.current = null;
    if (!start) return;
    const point = toImageCoords(event.clientX, event.clientY);
    if (point) {
      const rect: Rect = {
        x: Math.min(start.x, point.x),
        y: Math.min(start.y, point.y),
        width: Math.abs(point.x - start.x),
        height: Math.abs(point.y - start.y),
      };
      if (rect.width >= 24 && rect.height >= 24) {
        onChange({
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    }
    setDraft(null);
  };

  const displayed = draft ?? zone;

  return (
    <div className="zone-selector">
      <div
        ref={containerRef}
        className="zone-stage checker"
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={pointerUp}
      >
        <img src={imageUrl} alt="Zone produit" draggable={false} className="zone-image" />
        {displayed && displayed.width > 0 ? (
          <div
            className="zone-box"
            style={{
              left: `${(displayed.x / imageWidth) * 100}%`,
              top: `${(displayed.y / imageHeight) * 100}%`,
              width: `${(displayed.width / imageWidth) * 100}%`,
              height: `${(displayed.height / imageHeight) * 100}%`,
            }}
          />
        ) : null}
      </div>

      <div className="zone-footer">
        <p className="field-hint">
          {zone
            ? `Zone : ${zone.width} × ${zone.height} px à (${zone.x}, ${zone.y})`
            : "Glisse ton doigt autour du produit pour définir la zone."}
        </p>
        {zone ? (
          <button type="button" className="chip" onClick={() => onChange(null)}>
            Effacer
          </button>
        ) : null}
      </div>
    </div>
  );
};

export default ZoneSelector;
