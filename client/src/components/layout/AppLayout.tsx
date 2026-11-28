import { NavLink, Outlet } from "react-router-dom";
import { useSystemStatus } from "../../hooks/useSystemStatus";
import "./AppLayout.css";

const NAV = [
  { to: "/", label: "Capturer", icon: "📷", end: true },
  { to: "/historique", label: "Historique", icon: "🗂️", end: false },
  { to: "/reglages", label: "Réglages", icon: "⚙️", end: false },
];

const AppLayout = () => {
  const { data: status } = useSystemStatus();

  const warnings: string[] = [];
  if (status && !status.output.configured) {
    warnings.push("Dossier de destination non configuré : renseigne OUTPUT_DIR dans server/.env.");
  } else if (status?.output.configured && !status.output.writable) {
    warnings.push(`Dossier de destination inaccessible : ${status.output.dir}`);
  }
  if (status && !status.bg.ready) {
    warnings.push(status.bg.error ?? "Modèle de détourage indisponible.");
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-title">
          <img className="app-logo" src="/logo.jpeg" alt="Logo MADARIS" width={48} height={48} />
          <div>
            <h1>Capture Produits</h1>
            <p>
              {status
                ? `${status.bg.label} · ${status.output.configured ? "dossier prêt" : "dossier à configurer"}`
                : "connexion au serveur…"}
            </p>
          </div>
        </div>
        {status ? (
          <span className={`status-pill ${status.bg.ready ? "ok" : "ko"}`}>
            {status.bg.ready ? "prêt" : "modèle KO"}
          </span>
        ) : null}
      </header>

      {warnings.length > 0 ? (
        <output className="app-warning">
          {warnings.map((warning) => (
            <p key={warning}>⚠️ {warning}</p>
          ))}
        </output>
      ) : null}

      <main className="app-main">
        <Outlet />
      </main>

      <nav className="app-nav">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => `app-nav-link${isActive ? " active" : ""}`}
          >
            <span aria-hidden="true">{item.icon}</span>
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
};

export default AppLayout;
