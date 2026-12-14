import { useEffect, useState } from 'react';

export const SORT_OPTIONS = [
  { value: 'relevance', label: 'Pertinence' },
  { value: 'price_asc', label: 'Prix croissant' },
  { value: 'price_desc', label: 'Prix décroissant' },
  { value: 'recent', label: 'Plus récentes' },
];

export default function Filter({ categories, brands, conditions, value, onChange, onReset }) {
  const [inputs, setInputs] = useState({
    minPrice: value.minPrice,
    maxPrice: value.maxPrice,
    city: value.city,
  });

  useEffect(() => {
    setInputs({ minPrice: value.minPrice, maxPrice: value.maxPrice, city: value.city });
  }, [value.minPrice, value.maxPrice, value.city]);

  useEffect(() => {
    if (
      inputs.minPrice === value.minPrice &&
      inputs.maxPrice === value.maxPrice &&
      inputs.city === value.city
    ) {
      return undefined;
    }
    const timer = setTimeout(() => onChange(inputs), 400);
    return () => clearTimeout(timer);
  }, [inputs, value.minPrice, value.maxPrice, value.city, onChange]);

  const hasFilters =
    value.category ||
    value.brand ||
    value.condition ||
    value.minPrice ||
    value.maxPrice ||
    value.city ||
    value.sort !== 'relevance';

  return (
    <div className="card flex flex-wrap items-end gap-4 p-4">
      <div className="min-w-40 flex-1">
        <label htmlFor="filter-category" className="label">Catégorie</label>
        <select
          id="filter-category"
          value={value.category}
          onChange={(e) => onChange({ category: e.target.value })}
          className="input"
        >
          <option value="">Toutes les catégories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      <div className="min-w-40 flex-1">
        <label htmlFor="filter-brand" className="label">Marque</label>
        <select
          id="filter-brand"
          value={value.brand}
          onChange={(e) => onChange({ brand: e.target.value })}
          className="input"
        >
          <option value="">Toutes les marques</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
      </div>

      <div className="min-w-40 flex-1">
        <label htmlFor="filter-condition" className="label">État</label>
        <select
          id="filter-condition"
          value={value.condition}
          onChange={(e) => onChange({ condition: e.target.value })}
          className="input"
        >
          <option value="">Tous les états</option>
          {conditions.map((cond) => (
            <option key={cond.id} value={cond.id}>{cond.label}</option>
          ))}
        </select>
      </div>

      <fieldset className="flex items-end gap-2">
        <legend className="label">Prix (€)</legend>
        <input
          type="number"
          min="0"
          inputMode="decimal"
          aria-label="Prix minimum"
          placeholder="Min"
          value={inputs.minPrice}
          onChange={(e) => setInputs({ ...inputs, minPrice: e.target.value })}
          className="input w-24"
        />
        <span className="pb-2 text-slate-400">–</span>
        <input
          type="number"
          min="0"
          inputMode="decimal"
          aria-label="Prix maximum"
          placeholder="Max"
          value={inputs.maxPrice}
          onChange={(e) => setInputs({ ...inputs, maxPrice: e.target.value })}
          className="input w-24"
        />
      </fieldset>

      <div className="min-w-36">
        <label htmlFor="filter-city" className="label">Ville</label>
        <input
          id="filter-city"
          type="text"
          placeholder="Ex: Paris, Nantes…"
          value={inputs.city}
          onChange={(e) => setInputs({ ...inputs, city: e.target.value })}
          className="input w-36"
        />
      </div>

      <div className="min-w-40">
        <label htmlFor="filter-sort" className="label">Trier par</label>
        <select
          id="filter-sort"
          value={value.sort}
          onChange={(e) => onChange({ sort: e.target.value })}
          className="input"
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {hasFilters && (
        <button type="button" onClick={onReset} className="btn text-slate-600 hover:bg-slate-100">
          Réinitialiser
        </button>
      )}
    </div>
  );
}