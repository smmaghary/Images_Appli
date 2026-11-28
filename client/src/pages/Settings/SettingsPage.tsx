import { useState } from "react";
import { useBgModels, useSystemStatus } from "../../hooks/useSystemStatus";
import { api } from "../../lib/api";
import { formatBytes } from "../../lib/format";
import "./SettingsPage.css";

const Chip = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
  <span className={`state-chip ${ok ? "ok" : "ko"}`}>{children}</span>
);

const SettingsPage = () => {
  const status = useSystemStatus();
  const models = useBgModels();
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const data = status.data;

  const clearCache = async () => {
    setClearing(true);
    setMessage(null);
    try {
      const result = await api.clearBgCache();
      setMessage(`Cache vidé (${result.removed} fichier(s)).`);
    } catch (error) {
      setMessage(`Échec : ${(error as Error).message}`);
    } finally {
      setClearing(false);
    }
  };

  if (status.isPending) return <p className="notice">Chargement de l'état du serveur…</p>;
  if (status.isError || !data) {
    return (
      <p className="notice error">
        Serveur injoignable :{" "}
        {status.error instanceof Error ? status.error.message : "erreur réseau"}
      </p>
    );
  }

  return (
    <div className="settings-page">
      {message ? <p className="notice">{message}</p> : null}

      <section className="card">
        <header className="section-head">
          <h2>Accès depuis le téléphone</h2>
          <p>Ouvre l'une de ces adresses sur un appareil connecté au même réseau Wi-Fi.</p>
        </header>
        <ul className="url-list">
          {data.access.urls.map((url) => (
            <li key={url}>
              <a href={url} target="_blank" rel="noreferrer">
                {url}
              </a>
            </li>
          ))}
        </ul>
        <div className="state-row">
          <Chip ok={data.access.httpsEnabled}>
            {data.access.httpsEnabled ? "HTTPS actif" : "HTTP simple"}
          </Chip>
          <Chip ok={data.access.liveCameraAvailable}>
            {data.access.liveCameraAvailable ? "caméra live" : "photo native uniquement"}
          </Chip>
          <Chip ok={data.output.clientDist}>client compilé</Chip>
        </div>
        {!data.access.httpsEnabled ? (
          <p className="field-hint">
            Pour la caméra « live » dans la page : <code>npm run cert</code> puis
            <code> HTTPS_ENABLED=true</code> dans server/.env, et accepte le certificat sur le
            téléphone. Sans HTTPS, l'appareil photo natif fonctionne normalement.
          </p>
        ) : null}
      </section>

      <section className="card">
        <header className="section-head">
          <h2>Dossier de destination</h2>
          <p>Les images traitées sont écrites ici (server/.env → OUTPUT_DIR).</p>
        </header>
        <dl className="kv">
          <div>
            <dt>Chemin</dt>
            <dd className="mono">{data.output.dir ?? "non configuré"}</dd>
          </div>
          <div>
            <dt>État</dt>
            <dd>
              <Chip ok={data.output.configured}>configuré</Chip>{" "}
              <Chip ok={data.output.exists}>existe</Chip>{" "}
              <Chip ok={data.output.writable}>écriture</Chip>
            </dd>
          </div>
          <div>
            <dt>Taille max</dt>
            <dd>{data.output.maxSize} px</dd>
          </div>
        </dl>
      </section>

      <section className="card">
        <header className="section-head">
          <h2>Détourage</h2>
          <p>Modèle ONNX exécuté sur le serveur, sans connexion internet.</p>
        </header>
        <dl className="kv">
          <div>
            <dt>Modèle actif</dt>
            <dd>
              {data.bg.model} · {data.bg.fileSizeMb ? `${data.bg.fileSizeMb} Mo` : "fichier absent"}{" "}
              <Chip ok={data.bg.ready}>{data.bg.ready ? "prêt" : "indisponible"}</Chip>
            </dd>
          </div>
          <div>
            <dt>Entrée du réseau</dt>
            <dd>
              {data.bg.inputSize} × {data.bg.inputSize} px
            </dd>
          </div>
          <div>
            <dt>Fichier</dt>
            <dd className="mono">{data.bg.filePath}</dd>
          </div>
        </dl>
        {data.bg.error ? <p className="notice warn">{data.bg.error}</p> : null}

        <div className="model-list">
          {(models.data?.models ?? []).map((model) => (
            <div key={model.name} className={`model-row${model.active ? " active" : ""}`}>
              <div>
                <strong>{model.label}</strong>
                <p>{model.hint}</p>
              </div>
              <span className={`state-chip ${model.installed ? "ok" : "ko"}`}>
                {model.installed ? `${model.sizeMb} Mo` : "absent"}
              </span>
            </div>
          ))}
        </div>
        <p className="field-hint">
          Changer de modèle : <code>npm run models:fetch -- isnet-general-use</code> puis
          <code> BG_MODEL=isnet-general-use</code> dans server/.env et redémarre.
        </p>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => void clearCache()}
          disabled={clearing}
        >
          {clearing ? "Vidage…" : "Vider le cache de détourage"}
        </button>
      </section>

      <section className="card">
        <header className="section-head">
          <h2>Données locales</h2>
          <p>Historique et codes produits, stockés en JSON sur le serveur.</p>
        </header>
        <dl className="kv">
          <div>
            <dt>Images archivées</dt>
            <dd>{data.data.images}</dd>
          </div>
          <div>
            <dt>Codes produits</dt>
            <dd>{data.data.products}</dd>
          </div>
          <div>
            <dt>Dossier données</dt>
            <dd className="mono">{data.data.dir}</dd>
          </div>
          <div>
            <dt>Taille max d'envoi</dt>
            <dd>{formatBytes(data.limits.uploadMaxMb * 1024 * 1024)}</dd>
          </div>
        </dl>
      </section>

      <section className="card">
        <header className="section-head">
          <h2>Serveur</h2>
          <p>
            v{data.version} · Node {data.node} · {data.platform} · démarré depuis{" "}
            {Math.round(data.uptimeSec / 60)} min
          </p>
        </header>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => void status.refetch()}
          disabled={status.isFetching}
        >
          {status.isFetching ? "Actualisation…" : "Rafraîchir l'état"}
        </button>
      </section>
    </div>
  );
};

export default SettingsPage;
