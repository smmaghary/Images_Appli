import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useDeleteImage, useHistoryInfinite } from "../../hooks/useHistory";
import { api } from "../../lib/api";
import { formatBytes, formatDateTime } from "../../lib/format";
import "./HistoryPage.css";

const HistoryPage = () => {
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const history = useHistoryInfinite(debounced);
  const deleteImage = useDeleteImage();
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const items = useMemo(
    () => (history.data?.pages ?? []).flatMap((page) => page.items),
    [history.data],
  );
  const total = history.data?.pages[0]?.total ?? 0;

  return (
    <div className="history-page">
      <section className="card">
        <header className="section-head">
          <h2>Images enregistrées</h2>
          <p>
            {total > 0 ? `${total} image(s) archivée(s)` : "Aucune image pour l'instant"} · les
            fichiers sont sur le disque du serveur
          </p>
        </header>

        <input
          type="search"
          value={search}
          placeholder="Rechercher un code produit ou un nom…"
          onChange={(event) => setSearch(event.target.value)}
        />
      </section>

      {history.isPending ? (
        <p className="notice">Chargement…</p>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <span>🗂️</span>
          <p>Aucune image enregistrée.</p>
          <Link to="/" className="btn btn-primary">
            Prendre une photo
          </Link>
        </div>
      ) : (
        <>
          <div className="history-grid">
            {items.map((item) => (
              <article key={item.id} className="history-item">
                <a
                  className="history-thumb"
                  href={api.imageFileUrl(item.id)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <img src={api.imageFileUrl(item.id)} alt={item.code} loading="lazy" />
                </a>
                <div className="history-body">
                  <p className="history-code">{item.code}</p>
                  {item.productName ? <p className="history-name">{item.productName}</p> : null}
                  <p className="history-meta">
                    {item.width}×{item.height} · {formatBytes(item.bytes)} ·{" "}
                    {item.format.toUpperCase()}
                  </p>
                  <p className="history-date">{formatDateTime(item.createdAt)}</p>
                  {item.text.value ? (
                    <p className="history-text" title={item.text.value}>
                      “{item.text.value}”
                    </p>
                  ) : null}
                </div>
                <div className="history-actions">
                  <a className="chip" href={api.imageDownloadUrl(item.id)} download>
                    ⤓
                  </a>
                  {confirmId === item.id ? (
                    <>
                      <button
                        type="button"
                        className="chip danger"
                        onClick={() => {
                          deleteImage.mutate({ id: item.id, deleteFile: true });
                          setConfirmId(null);
                        }}
                      >
                        Confirmer
                      </button>
                      <button type="button" className="chip" onClick={() => setConfirmId(null)}>
                        Annuler
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="chip"
                      onClick={() => setConfirmId(item.id)}
                      aria-label="Supprimer"
                    >
                      🗑
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>

          {history.hasNextPage ? (
            <button
              type="button"
              className="btn btn-ghost btn-block"
              disabled={history.isFetchingNextPage}
              onClick={() => void history.fetchNextPage()}
            >
              {history.isFetchingNextPage ? "Chargement…" : "Charger plus"}
            </button>
          ) : null}
        </>
      )}
    </div>
  );
};

export default HistoryPage;
