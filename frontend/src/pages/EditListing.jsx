import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getCategories } from '../api/categories';
import { getBrands, getConditions, getListing, updateListing } from '../api/listings';
import Spinner from '../components/Spinner';
import { useAuth } from '../context/AuthContext';

const field = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';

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

export default function EditListing() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [listing, setListing] = useState(null);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [conditions, setConditions] = useState([]);
  const [form, setForm] = useState(null);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([getCategories(), getBrands(), getConditions()])
      .then(([c, b, s]) => {
        setCategories(c);
        setBrands(b);
        setConditions(s);
      })
      .catch(() => {});
    getListing(id)
      .then(setListing)
      .catch((e) => setError(e.message || 'Annonce introuvable'));
  }, [id]);

  // Préremplissage : les listes renvoient des noms, le formulaire a besoin des ids
  useEffect(() => {
    if (!listing || !categories.length || !brands.length || !conditions.length) return;
    setForm({
      title: listing.title,
      description: listing.description ?? '',
      price: String(listing.price),
      categoryId: String(categories.find((c) => c.name === listing.category)?.id ?? ''),
      brandId: String(brands.find((b) => b.name === listing.brand)?.id ?? ''),
      conditionId: String(conditions.find((c) => c.label === listing.condition)?.id ?? ''),
      city: listing.city ?? '',
    });
  }, [listing, categories, brands, conditions]);

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  if (error && !listing) {
    return (
      <div className="space-y-4 py-12 text-center">
        <p className="text-red-600">{error}</p>
        <Link to="/" className="btn border border-slate-300">Retour à l’accueil</Link>
      </div>
    );
  }
  if (!listing || !form) return <Spinner />;

  if (user?._id !== listing.sellerId) {
    return <p className="py-12 text-center text-red-600">Vous n’êtes pas le vendeur de cette annonce.</p>;
  }

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const currentImage = listing.images?.find((src) => !src.includes('cdn.example.com'));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const changes = {
        title: form.title,
        description: form.description,
        price: form.price,
        categoryId: Number(form.categoryId),
        brandId: Number(form.brandId),
        conditionId: Number(form.conditionId),
        location: { city: form.city, postalCode: '' },
      };
      if (file) changes.images = [await fileToDataUrl(file)];
      await updateListing(listing._id, changes);
      navigate(`/annonce/${listing._id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Modifier l’annonce</h1>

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

      <div className="space-y-2">
        {(preview || currentImage) && (
          <img src={preview ?? currentImage} alt="Aperçu" className="h-56 w-full rounded-xl object-cover" />
        )}
        <label className="btn inline-block cursor-pointer border border-slate-300 text-slate-700 hover:bg-slate-50">
          {preview || currentImage ? 'Changer la photo' : 'Ajouter une photo'}
          <input type="file" accept="image/*" className="hidden"
                 onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
      </div>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <div className="flex gap-3">
        <button type="submit" disabled={busy} className="btn-primary flex-1 disabled:opacity-50">
          {busy ? 'Enregistrement…' : 'Enregistrer'}
        </button>
        <Link to={`/annonce/${listing._id}`} className="btn border border-slate-300 text-slate-700">
          Annuler
        </Link>
      </div>
    </form>
  );
}