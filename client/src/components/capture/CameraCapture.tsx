import { useCallback, useEffect, useRef, useState } from "react";
import { canvasToBlob, createCanvas, getContext } from "../../lib/imageProcessing";
import "./CameraCapture.css";

type CameraMode = "live" | "native";

type Props = {
  onCapture: (blob: Blob) => void;
  busy?: boolean;
};

const liveSupported = (): boolean =>
  typeof navigator !== "undefined" &&
  typeof navigator.mediaDevices?.getUserMedia === "function" &&
  window.isSecureContext;

/**
 * Prise de photo depuis le téléphone.
 * - « Caméra live » : aperçu vidéo dans la page (nécessite HTTPS ou localhost).
 * - « Appareil photo » : ouvre l'app native via <input capture="environment">, fonctionne en HTTP simple.
 */
const CameraCapture = ({ onCapture, busy = false }: Props) => {
  const live = liveSupported();
  const [mode, setMode] = useState<CameraMode>(live ? "live" : "native");
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [streamError, setStreamError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const stopStream = useCallback(() => {
    for (const track of streamRef.current?.getTracks() ?? []) track.stop();
    streamRef.current = null;
    setReady(false);
  }, []);

  useEffect(() => {
    if (mode !== "live" || !live) {
      stopStream();
      return;
    }

    let cancelled = false;
    setStreamError(null);

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 2560 },
            height: { ideal: 2560 },
          },
          audio: false,
        });
        if (cancelled) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setReady(true);
      } catch (error) {
        if (!cancelled) {
          setStreamError(
            `Caméra inaccessible : ${(error as Error).message}. Utilise l'onglet « Appareil photo ».`,
          );
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [mode, facing, live, stopStream]);

  const shoot = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = createCanvas(video.videoWidth, video.videoHeight);
    const ctx = getContext(canvas);
    ctx.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
    const blob = await canvasToBlob(canvas, "image/jpeg", 0.95);
    onCapture(blob);
  };

  const handleFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) onCapture(file);
    event.target.value = "";
  };

  return (
    <div className="camera">
      <div className="camera-tabs">
        <button
          type="button"
          className={`camera-tab${mode === "live" ? " active" : ""}`}
          onClick={() => setMode("live")}
          disabled={!live}
          title={live ? undefined : "Nécessite HTTPS (npm run cert)"}
        >
          Caméra live
        </button>
        <button
          type="button"
          className={`camera-tab${mode === "native" ? " active" : ""}`}
          onClick={() => setMode("native")}
        >
          Appareil photo
        </button>
      </div>

      {mode === "live" ? (
        <>
          <div className="camera-stage">
            <video ref={videoRef} className="camera-video" playsInline muted autoPlay />
            {!ready ? (
              <div className="camera-placeholder">
                <span className="camera-placeholder-icon">📷</span>
                <p>{streamError ?? "Activation de la caméra…"}</p>
                {streamError ? (
                  <p>
                    En HTTP simple, les navigateurs bloquent la caméra. Génère un certificat (
                    <code>npm run cert</code>) ou utilise l'onglet « Appareil photo ».
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="camera-row">
            <button
              type="button"
              className="camera-switch"
              onClick={() =>
                setFacing((current) => (current === "environment" ? "user" : "environment"))
              }
            >
              ⟲ Changer
            </button>
            <button
              type="button"
              className="camera-shutter"
              style={{ flex: 1 }}
              onClick={() => void shoot()}
              disabled={!ready || busy}
            >
              ◉ Prendre la photo
            </button>
          </div>
        </>
      ) : (
        <div className="camera-actions">
          <button
            type="button"
            className="camera-shutter"
            onClick={() => cameraInputRef.current?.click()}
            disabled={busy}
          >
            📸 Ouvrir l'appareil photo
          </button>
          <button
            type="button"
            className="camera-choose"
            onClick={() => galleryInputRef.current?.click()}
            disabled={busy}
          >
            🖼️ Choisir une photo existante
          </button>
        </div>
      )}

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFile}
        hidden
      />
      <input ref={galleryInputRef} type="file" accept="image/*" onChange={handleFile} hidden />

      {!live ? (
        <p className="install-hint">
          Accès en HTTP simple : la caméra « live » est bloquée par le navigateur, l'appareil photo
          natif du téléphone fonctionne parfaitement. Pour l'aperçu vidéo, active HTTPS (
          <code>npm run cert</code> puis <code>HTTPS_ENABLED=true</code>).
        </p>
      ) : null}
    </div>
  );
};

export default CameraCapture;
