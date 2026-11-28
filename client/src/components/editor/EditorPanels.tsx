import type { BackgroundMode, CutoutMode, TextOptions, TextPosition } from "../../types";
import "./EditorPanels.css";

const BACKGROUNDS: {
  mode: BackgroundMode;
  label: string;
  swatch: string;
  requiresCutout: boolean;
}[] = [
  { mode: "original", label: "Photo d'origine", swatch: "#334155", requiresCutout: false },
  { mode: "white", label: "Fond blanc", swatch: "#ffffff", requiresCutout: true },
  { mode: "black", label: "Fond noir", swatch: "#000000", requiresCutout: true },
  { mode: "transparent", label: "Transparent (PNG)", swatch: "transparent", requiresCutout: true },
];

type BackgroundProps = {
  mode: BackgroundMode;
  customColor: string;
  cutoutApplied: boolean;
  onChange: (mode: BackgroundMode, color?: string) => void;
};

/** Choix du fond : photo intacte, blanc, noir ou transparent. */
export const BackgroundPanel = ({
  mode,
  customColor,
  cutoutApplied,
  onChange,
}: BackgroundProps) => (
  <section className="card">
    <header className="section-head">
      <h2>Fond de l'image</h2>
      <p>
        {cutoutApplied
          ? "Le produit est détouré : choisis le fond final."
          : "Les fonds blanc/noir/transparent deviennent disponibles après le détourage."}
      </p>
    </header>

    <div className="segmented">
      {BACKGROUNDS.map((item) => (
        <button
          key={item.mode}
          type="button"
          className={mode === item.mode ? "active" : ""}
          disabled={item.requiresCutout && !cutoutApplied}
          onClick={() => onChange(item.mode)}
        >
          <span
            className="swatch"
            style={{
              background:
                item.swatch === "transparent"
                  ? "conic-gradient(#94a3b8 0 25%, #e2e8f0 0 50%, #94a3b8 0 75%, #e2e8f0 0)"
                  : item.swatch,
            }}
          />
          {item.label}
        </button>
      ))}
    </div>

    {cutoutApplied ? (
      <label className="field">
        <span className="field-label">
          Couleur personnalisée <strong>{customColor}</strong>
        </span>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <input
            type="color"
            value={customColor}
            onChange={(event) => onChange("white", event.target.value)}
          />
          <button type="button" className="chip" onClick={() => onChange("white", customColor)}>
            Appliquer cette couleur
          </button>
        </div>
      </label>
    ) : null}
  </section>
);

/** Grille 3×3 dans l'ordre visuel (null = case vide). */
const POSITION_GRID: ({ value: TextPosition; label: string; title: string } | null)[] = [
  { value: "top-left", label: "↖", title: "En haut à gauche" },
  { value: "top-center", label: "↑", title: "En haut au centre" },
  { value: "top-right", label: "↗", title: "En haut à droite" },
  null,
  { value: "center", label: "◎", title: "Au centre" },
  null,
  { value: "bottom-left", label: "↙", title: "En bas à gauche" },
  { value: "bottom-center", label: "↓", title: "En bas au centre" },
  { value: "bottom-right", label: "↘", title: "En bas à droite" },
];

const COLORS = ["#111111", "#ffffff", "#ef4444", "#2563eb", "#f59e0b", "#16a34a", "#7c3aed"];

type TextProps = {
  value: TextOptions;
  code: string;
  onChange: (patch: Partial<TextOptions>) => void;
};

/** Texte incrusté : multi-lignes, couleur, position, taille, code produit optionnel. */
export const TextOptionsPanel = ({ value, code, onChange }: TextProps) => (
  <section className="card">
    <header className="section-head">
      <h2>Texte sur l'image</h2>
      <p>
        Écris ce que tu veux incruster (taille, matière…). Les retours à la ligne sont conservés.
      </p>
    </header>

    <label className="field">
      <span className="field-label">Texte</span>
      <textarea
        value={value.value}
        placeholder={"Ex.\nTAILLE : XL\nCoton bio"}
        onChange={(event) => onChange({ value: event.target.value })}
        rows={3}
      />
    </label>

    <label className="field">
      <span className="field-label">
        Couleur <strong>{value.color}</strong>
      </span>
      <div className="color-row">
        {COLORS.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={`Couleur ${color}`}
            className={`color-dot${value.color.toLowerCase() === color.toLowerCase() ? " active" : ""}`}
            style={{ background: color }}
            onClick={() => onChange({ color })}
          />
        ))}
        <input
          type="color"
          value={value.color}
          onChange={(event) => onChange({ color: event.target.value })}
        />
      </div>
      <span className="field-hint">
        Un contour contrasté est ajouté automatiquement pour rester lisible.
      </span>
    </label>

    <div className="field">
      <span className="field-label">Position</span>
      <div className="position-grid">
        {POSITION_GRID.map((cell, index) =>
          cell ? (
            <button
              key={cell.value}
              type="button"
              className={`position-cell${value.position === cell.value ? " active" : ""}`}
              onClick={() => onChange({ position: cell.value })}
              aria-label={cell.title}
              title={cell.title}
            >
              {cell.label}
            </button>
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: cases vides d'une grille fixe
            <span key={`empty-${index}`} className="position-cell-empty" />
          ),
        )}
      </div>
    </div>

    <label className="field">
      <span className="field-label">
        Taille du texte <strong>{value.fontSizePct}%</strong>
      </span>
      <input
        type="range"
        min={2}
        max={16}
        step={0.5}
        value={value.fontSizePct}
        onChange={(event) => onChange({ fontSizePct: Number(event.target.value) })}
      />
    </label>

    <label className="switch-row">
      <input
        type="checkbox"
        checked={value.includeCode}
        onChange={(event) => onChange({ includeCode: event.target.checked })}
      />
      <span>
        Afficher aussi le code produit {code ? <code>{code}</code> : "(à renseigner plus bas)"}
      </span>
    </label>
  </section>
);

type CutoutProps = {
  mode: CutoutMode;
  cutoutApplied: boolean;
  hasZone: boolean;
  busy: boolean;
  onSelect: (mode: CutoutMode) => void;
  onRecalculate: () => void;
};

/** Choix de la méthode de détourage : automatique sur toute l'image ou sur une zone. */
export const CutoutPanel = ({
  mode,
  cutoutApplied,
  hasZone,
  busy,
  onSelect,
  onRecalculate,
}: CutoutProps) => (
  <section className="card">
    <header className="section-head">
      <h2>Détourage du produit</h2>
      <p>Deux façons de retirer l'arrière-plan.</p>
    </header>

    <div className="segmented">
      <button
        type="button"
        className={mode === "none" ? "active" : ""}
        disabled={busy}
        onClick={() => onSelect("none")}
      >
        <span>🚫</span>
        Aucun
      </button>
      <button
        type="button"
        className={mode === "auto" ? "active" : ""}
        disabled={busy}
        onClick={() => onSelect("auto")}
      >
        <span>✨</span>
        Auto
      </button>
      <button
        type="button"
        className={mode === "zone" ? "active" : ""}
        disabled={busy}
        onClick={() => onSelect("zone")}
      >
        <span>🔍</span>
        Zone
      </button>
    </div>

    <p className="field-hint">
      <strong>Auto</strong> : le modèle détecte le produit sur toute l'image.
      <br />
      <strong>Zone</strong> : tu encadres le produit à la main, le modèle ne travaille que sur cette
      zone (plus fiable quand le fond est chargé ou qu'il y a plusieurs objets).
    </p>

    {cutoutApplied ? (
      <button
        type="button"
        className="btn btn-ghost btn-block"
        onClick={onRecalculate}
        disabled={busy}
      >
        ⟳ Recalculer le détourage
      </button>
    ) : null}

    {mode === "zone" && !hasZone ? (
      <p className="notice warn">
        Encadre le produit sur l'image ci-dessus, puis lance le détourage.
      </p>
    ) : null}
  </section>
);

type OutputProps = {
  format: "png" | "jpeg" | "webp";
  quality: number;
  square: boolean;
  maxSize: number;
  transparentBackground: boolean;
  onChange: (patch: {
    format?: "png" | "jpeg" | "webp";
    quality?: number;
    square?: boolean;
    maxSize?: number;
  }) => void;
};

/** Format, poids, cadre carré et taille maximale du fichier final. */
export const OutputPanel = ({
  format,
  quality,
  square,
  maxSize,
  transparentBackground,
  onChange,
}: OutputProps) => (
  <section className="card">
    <header className="section-head">
      <h2>Fichier de sortie</h2>
      <p>Le fichier est écrit dans le dossier configuré sur le serveur.</p>
    </header>

    <label className="field">
      <span className="field-label">Format</span>
      <select
        value={format}
        onChange={(event) => onChange({ format: event.target.value as OutputProps["format"] })}
      >
        <option value="png">PNG (sans perte, transparence)</option>
        <option value="webp">WebP (léger, transparence)</option>
        <option value="jpeg" disabled={transparentBackground}>
          JPEG (photo, pas de transparence)
        </option>
      </select>
      {transparentBackground ? (
        <span className="field-hint">
          Fond transparent : JPEG ne gère pas la transparence, choisis PNG ou WebP.
        </span>
      ) : null}
    </label>

    {format !== "png" ? (
      <label className="field">
        <span className="field-label">
          Qualité <strong>{quality}%</strong>
        </span>
        <input
          type="range"
          min={40}
          max={100}
          step={1}
          value={quality}
          onChange={(event) => onChange({ quality: Number(event.target.value) })}
        />
      </label>
    ) : null}

    <label className="field">
      <span className="field-label">
        Taille maximale <strong>{maxSize} px</strong>
      </span>
      <select
        value={maxSize}
        onChange={(event) => onChange({ maxSize: Number(event.target.value) })}
      >
        <option value={800}>800 px (vignette)</option>
        <option value={1200}>1200 px</option>
        <option value={1600}>1600 px (recommandé)</option>
        <option value={2000}>2000 px</option>
      </select>
    </label>

    <label className="switch-row">
      <input
        type="checkbox"
        checked={square}
        onChange={(event) => onChange({ square: event.target.checked })}
      />
      <span>Cadre carré (padding autour du produit, idéal pour une fiche produit)</span>
    </label>
  </section>
);
