import type { Product } from "@/lib/types";
import { Icon } from "./icons";

type Props = { product: Product; flagged: string[]; open: boolean; onClose: () => void };

export default function ProductPanel({ product, flagged, open, onClose }: Props) {
  return (
    <aside className={`product ${open ? "open" : ""}`} aria-label="Linked product page">
      <div className="product-head">
        <h2>Product page</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close product page">
          <Icon name="close" />
        </button>
      </div>
      <section className="card">
        <h3 className="product-title">{product.title}</h3>
        <p className="muted">{product.type}, {product.id}</p>
        <dl className="numbers">
          <div><dt>Price</dt><dd>${product.price}</dd></div>
          <div><dt>Size</dt><dd>{product.size}</dd></div>
        </dl>
        <p>{product.description}</p>
      </section>
      <section className="card">
        <h3>Ingredients</h3>
        <ul className="ingredients">
          {product.ingredients.split(/,\s*/).map((name, n) => (
            <li key={n} className={flagged.includes(name) ? "flagged" : ""}>{name}</li>
          ))}
        </ul>
      </section>
      <section className="card">
        <h3>Allergen statement</h3>
        {product.allergens
          ? <p>{product.allergens}</p>
          : <p className="blank">Blank on this page. Treat as unknown.</p>}
      </section>
      <section className="card">
        <h3>How to use</h3>
        <p>{product.usage}</p>
      </section>
    </aside>
  );
}
