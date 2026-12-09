import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { deleteListing, getListing, updateListing } from '../api/listings';
import Spinner from '../components/Spinner';
import { useAuth } from '../context/AuthContext';

export default function ListingDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [listing, setListing] = useState(null);
  const [error, setError] = useState('');
  const [imageIndex, setImageIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [bought, setBought] = useState(false);

  const buy = async () => {
    if (!user) return navigate('/connexion');
    setBusy(true);
    try {
      await updateListing(listing._id, { status: 'sold' });
      setBought(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    setListing(null);
    setError('');
    setImageIndex(0);
    getListing(id)
      .then(setListing)
      .catch((e) => setError(e.message || 'Annonce introuvable'));
  }, [id]);

  if (error && !listing) {
    return (
      <div className="space-y-4 py-12 text-center">
        <p className="text-red-600">{error}</p>
        <Link to="/" className="btn border border-slate-300">Retour à l’accueil</Link>
      </div>
    );
  }
  if (!listing) return <Spinner />;

  const isOwner = user && user._id === listing.sellerId;
  const isSold = listing.status === 'sold' || bought;
  const images = listing.images ?? [];

  const markSold = async () => {
    setBusy(true);
    try {
      await updateListing(listing._id, { status: 'sold' });
      navigate('/');
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm('Supprimer cette annonce ?')) return;
    setBusy(true);
    try {
      await deleteListing(listing._id);
      navigate('/');
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  const details = [
    ['Marque', listing.brand],
    ['Catégorie', listing.category],
    ['État', listing.condition],
    ['Ville', listing.city],
    ['Publiée le', new Date(listing.createdAt).toLocaleDateString('fr-FR')],
  ].filter(([, value]) => value);

  return (
    <div className="grid gap-8 md:grid-cols-2">
      {/* Galerie */}
      <div>
        <div className="aspect-square overflow-hidden rounded-2xl bg-slate-100">
          {images.length > 0 ? (
            <img src={images[imageIndex]} alt={listing.title} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-slate-400">Pas de photo</div>
          )}
        </div>
        {images.length > 1 && (
          <div className="mt-3 flex gap-2">
            {images.map((src, i) => (
              <button
                key={src}
                onClick={() => setImageIndex(i)}
                className={`h-16 w-16 overflow-hidden rounded-lg border-2 ${
                  i === imageIndex ? 'border-indigo-600' : 'border-transparent'
                }`}
              >
                <img src={src} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Infos */}
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{listing.title}</h1>
          <p className="mt-2 text-3xl font-bold text-indigo-600">{listing.price.toFixed(2)} €</p>
        </div>

        <dl className="grid grid-cols-2 gap-y-2 text-sm">
          {details.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-slate-500">{label}</dt>
              <dd className="text-slate-900">{value}</dd>
            </div>
          ))}
        </dl>

        {listing.description && (
          <p className="whitespace-pre-line text-slate-700">{listing.description}</p>
        )}

        {listing.seller && (
          <Link
            to={`/profil/${listing.seller._id}`}
            className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 font-semibold uppercase text-indigo-700">
              {listing.seller.username[0]}
            </span>
            <span>
              <span className="block text-xs text-slate-500">Vendu par</span>
              <span className="font-medium text-slate-900">{listing.seller.username}</span>
            </span>
          </Link>
        )}

        {bought ? (
          <p className="font-medium text-green-600">Achat confirmé, l’annonce est marquée vendue.</p>
        ) : isSold ? (
          <p className="rounded-lg bg-slate-100 px-4 py-3 text-center font-medium text-slate-600">
            Cette annonce est vendue.
          </p>
        ) : (
          !isOwner && (
            <button onClick={buy} disabled={busy} className="btn w-full bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50">
              Acheter
            </button>
          )
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}

        {isOwner && (
          <div className="flex gap-3">
            <Link
              to={`/annonce/${listing._id}/modifier`}
              className="btn flex-1 bg-indigo-600 text-center text-white hover:bg-indigo-700"
            >
              Modifier l’annonce
            </Link>
            {!isSold && (
              <button onClick={markSold} disabled={busy} className="btn border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                Marquer comme vendu
              </button>
            )}
            <button onClick={remove} disabled={busy} className="btn border border-red-300 text-red-600 hover:bg-red-50 disabled:opacity-50">
              Supprimer
            </button>
          </div>
        )}
      </div>
    </div>
  );
}