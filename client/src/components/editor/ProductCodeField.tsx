import { useProducts } from "../../hooks/useProducts";
import "./EditorPanels.css";

type Props = {
  code: string;
  name: string;
  onChange: (patch: { code?: string; name?: string }) => void;
};

/** Code produit obligatoire + nom optionnel, avec autocomplétion sur les codes déjà utilisés. */
const ProductCodeField = ({ code, name, onChange }: Props) => {
  const { data: products } = useProducts();
  const known = (products ?? []).find(
    (product) => product.code.toLowerCase() === code.trim().toLowerCase(),
  );

  return (
    <section className="card">
      <header className="section-head">
        <h2>Code produit</h2>
        <p>
          Il sert de nom de fichier : <code>CODE.ext</code>
        </p>
      </header>

      <div className="code-field">
        <label className="field">
          <span className="field-label">
            Code
            {code.trim() ? (
              <span className={`code-badge${known ? "" : " new"}`}>
                {known ? `connu · ${known.usageCount} photo(s)` : "nouveau"}
              </span>
            ) : null}
          </span>
          <input
            type="text"
            value={code}
            placeholder="Ex. ART-1234"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            list="product-codes"
            onChange={(event) => onChange({ code: event.target.value })}
          />
          <datalist id="product-codes">
            {(products ?? []).map((product) => (
              <option key={product.code} value={product.code}>
                {product.name}
              </option>
            ))}
          </datalist>
        </label>

        <label className="field">
          <span className="field-label">Nom du produit (optionnel)</span>
          <input
            type="text"
            value={name}
            placeholder={known?.name || "Ex. Chemise en lin"}
            onChange={(event) => onChange({ name: event.target.value })}
          />
        </label>
      </div>
    </section>
  );
};

export default ProductCodeField;
