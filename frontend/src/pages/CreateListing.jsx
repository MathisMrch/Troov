import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getCategories } from '../api/categories';
import { createListing, getBrands, getConditions } from '../api/listings';

const field = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';

// Réduit l'image à 800 px max et la convertit en texte (data URL) pour la stocker en base
const fileToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, 800 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => reject(new Error('Image illisible'));
    img.src = url;
  });

export default function CreateListing() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [conditions, setConditions] = useState([]);
  const [form, setForm] = useState({
    title: '', description: '', price: '',
    categoryId: '', brandId: '', conditionId: '', city: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
    useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  useEffect(() => {
    getCategories().then(setCategories).catch(() => {});
    getBrands().then(setBrands).catch(() => {});
    getConditions().then(setConditions).catch(() => {});
  }, []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const imageData = file ? await fileToDataUrl(file) : null;
      const created = await createListing({
        title: form.title,
        description: form.description,
        price: form.price,
        categoryId: Number(form.categoryId),
        brandId: Number(form.brandId),
        conditionId: Number(form.conditionId),
        images: imageData ? [imageData] : [],
        ...(form.city && { location: { city: form.city, postalCode: '' } }),
      });
      navigate(`/annonce/${created._id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Publier une annonce</h1>

      <input className={field} placeholder="Titre" required minLength={3} maxLength={100}
             value={form.title} onChange={set('title')} />
      <textarea className={field} placeholder="Description" rows={4} maxLength={2000}
                value={form.description} onChange={set('description')} />
      <input className={field} type="number" step="0.01" min="0" placeholder="Prix (€)" required
             value={form.price} onChange={set('price')} />

      <select className={field} required value={form.categoryId} onChange={set('categoryId')}>
        <option value="">Catégorie</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <select className={field} required value={form.brandId} onChange={set('brandId')}>
        <option value="">Marque</option>
        {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      <select className={field} required value={form.conditionId} onChange={set('conditionId')}>
        <option value="">État</option>
        {conditions.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>

      <input className={field} placeholder="Ville" value={form.city} onChange={set('city')} />

      <div>
        <input
            id="image-input"
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />

        {file ? (
            <div className="relative overflow-hidden rounded-xl border border-slate-200">
            <img src={preview} alt="Aperçu" className="h-56 w-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-slate-900/70 px-3 py-2 text-sm text-white">
                <span className="truncate">{file.name}</span>
                <div className="flex shrink-0 gap-2">
                <label htmlFor="image-input" className="cursor-pointer rounded-md bg-white/20 px-2 py-1 hover:bg-white/30">
                    Changer
                </label>
                <button type="button" onClick={() => setFile(null)} className="rounded-md bg-white/20 px-2 py-1 hover:bg-white/30">
                    Retirer
                </button>
                </div>
            </div>
            </div>
        ) : (
            <label
            htmlFor="image-input"
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped?.type.startsWith('image/')) setFile(dropped);
            }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                dragging ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-indigo-50/50'
            }`}
            >
            <svg className="h-10 w-10 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
            </svg>
            <span className="text-sm font-medium text-slate-700">Ajouter une photo</span>
            <span className="text-xs text-slate-500">Cliquez ou glissez une image ici</span>
            </label>
        )}
        </div>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-50">
        {busy ? 'Publication…' : 'Publier'}
      </button>
    </form>
  );
}