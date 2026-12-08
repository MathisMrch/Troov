import { useEffect, useRef, useState } from 'react';
import { getCategories } from '../api/categories';
import { createListing, getBrands, getConditions } from '../api/listings';
import { FormError } from './AuthCard';

const INITIAL_FORM = { title: '', price: '', categoryId: '', brandId: '', conditionId: '' };

// Marques par ordre alphabétique, "Autre" toujours en dernier
const sortBrands = (brands) =>
  [...brands].sort(
    (a, b) => (a.slug === 'autre') - (b.slug === 'autre') || a.name.localeCompare(b.name, 'fr'),
  );

function Select({ id, label, value, onChange, options }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <select id={id} name={id} required value={value} onChange={onChange} className="input">
        <option value="">Choisir…</option>
        {options.map(({ id: optionId, label: optionLabel }) => (
          <option key={optionId} value={optionId}>{optionLabel}</option>
        ))}
      </select>
    </div>
  );
}

// Fenêtre modale de création d'annonce (POST /listings).
// onCreated(listing) est appelé avec l'annonce renvoyée par l'API.
export default function CreateListingModal({ onClose, onCreated }) {
  const dialogRef = useRef(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [refs, setRefs] = useState(null); // null tant que les listes se chargent
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  // Référentiels MongoDB : categories, brands, conditions
  useEffect(() => {
    Promise.all([getCategories(), getBrands(), getConditions()])
      .then(([categories, brands, conditions]) =>
        setRefs({ categories, brands: sortBrands(brands), conditions }),
      )
      .catch(() => setError('Impossible de charger les catégories, marques et états.'));
  }, []);

  const requestClose = () => {
    if (!submitting) onClose();
  };

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.title.trim().length < 3) {
      setError('Le titre doit contenir au moins 3 caractères.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const listing = await createListing({
        title: form.title.trim(),
        price: form.price,
        categoryId: Number(form.categoryId),
        brandId: Number(form.brandId),
        conditionId: Number(form.conditionId),
      });
      onCreated(listing);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="create-listing-title"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onClick={(e) => e.target === e.currentTarget && requestClose()}
      className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-white p-0 text-slate-800 shadow-xl backdrop:bg-slate-900/50"
    >
      <form onSubmit={handleSubmit} className="space-y-5 p-6">
        <h2 id="create-listing-title" className="text-xl font-bold text-slate-900">
          Publier une annonce
        </h2>

        <FormError message={error} />

        <div>
          <label htmlFor="title" className="label">Titre</label>
          <input id="title" name="title" required minLength={3} maxLength={100} value={form.title} onChange={handleChange} className="input" placeholder="ex. Pull en laine taille M" />
        </div>

        <div>
          <label htmlFor="price" className="label">Prix (€)</label>
          <input id="price" name="price" type="number" required min="0" step="0.01" inputMode="decimal" value={form.price} onChange={handleChange} className="input" />
        </div>

        <Select
          id="categoryId"
          label="Catégorie"
          value={form.categoryId}
          onChange={handleChange}
          options={(refs?.categories ?? []).map((c) => ({ id: c.id, label: c.name }))}
        />
        <Select
          id="brandId"
          label="Marque"
          value={form.brandId}
          onChange={handleChange}
          options={(refs?.brands ?? []).map((b) => ({ id: b.id, label: b.name }))}
        />
        <Select
          id="conditionId"
          label="État"
          value={form.conditionId}
          onChange={handleChange}
          options={(refs?.conditions ?? []).map((c) => ({ id: c.id, label: c.label }))}
        />

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={requestClose} disabled={submitting} className="btn-secondary">
            Annuler
          </button>
          <button type="submit" disabled={!refs || submitting} className="btn-primary">
            {submitting ? 'Publication…' : 'Publier'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
