//remplacer : import { Link } from 'react-router-dom'; par:
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';

const CATEGORY_STYLES = {
  // Clés = categories.name dans MongoDB
  Robes: 'from-pink-50 to-rose-100 text-rose-700',
  Chaussures: 'from-sky-100 to-indigo-100 text-indigo-700',
  Vestes: 'from-stone-100 to-yellow-100 text-yellow-800',
  Hauts: 'from-amber-50 to-orange-100 text-orange-700',
  Pantalons: 'from-blue-50 to-blue-100 text-blue-700',
  Sacs: 'from-violet-50 to-purple-100 text-purple-700',
  Accessoires: 'from-teal-50 to-cyan-100 text-cyan-700',
  Sport: 'from-emerald-50 to-green-100 text-green-700',
  Bijoux: 'from-fuchsia-50 to-fuchsia-100 text-fuchsia-700',
};

const formatPrice = (price) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(price);

export default function ListingCard({ listing }) {
const { user } = useAuth();

const { isFavorite, toggleFavorite, loading } = useFavorites();

const [pending, setPending] = useState(false);

const liked = isFavorite(listing._id);

const handleFavorite = async () => {
  if (!user) {
    alert('Connectez-vous pour ajouter des favoris.');
    return;
  }

  setPending(true);

  try {
    await toggleFavorite(listing);
  } catch (error) {
    alert(error.message);
  } finally {
    setPending(false);
  }
};
  const style = CATEGORY_STYLES[listing.category] ?? 'from-slate-100 to-slate-200 text-slate-600';

  return (
    <article className="card flex flex-col overflow-hidden transition-shadow hover:shadow-md">
      {/* Emplacement de l'image, remplacée plus tard par listing.images[0] */}

      {/* <div className={`flex h-36 items-center justify-center bg-gradient-to-br ${style}`}>
        <span className="text-sm font-semibold tracking-wide uppercase">{listing.category}</span>
      </div> */}

<div className={`relative flex h-36 items-center justify-center bg-gradient-to-br ${style}`}>

  <span className="text-sm font-semibold tracking-wide uppercase">
    {listing.category}
  </span>

  <button
    type="button"
    onClick={handleFavorite}
    disabled={pending || loading}
    aria-pressed={liked}
    title={liked ? 'Retirer des favoris' : 'Ajouter aux favoris'}
    aria-label={liked ? 'Retirer des favoris' : 'Ajouter aux favoris'}
    className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm transition hover:scale-110 disabled:opacity-50"
  >
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill={liked ? '#ef4444' : 'none'}
      stroke={liked ? '#ef4444' : '#64748b'}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  </button>

</div>



      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-semibold text-slate-900">{listing.title}</h3>
          <span className="shrink-0 font-semibold text-indigo-600">{formatPrice(listing.price)}</span>
        </div>
        <p className="line-clamp-2 text-sm text-slate-600">{listing.description}</p>

        {listing.reason && (
          <p className="rounded-md bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700">
            {listing.reason}
          </p>
        )}

        <div className="mt-auto flex items-center justify-between pt-2 text-xs text-slate-500">
          <span>{[listing.brand, listing.condition, listing.city].filter(Boolean).join(' · ')}</span>
          {listing.seller && (
            <Link to={`/profil/${listing.seller._id}`} className="font-medium hover:text-indigo-600">
              @{listing.seller.username}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
