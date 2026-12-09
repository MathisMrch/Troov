// Annonces et recommandations routes FastAPI : /listings, /recommendations

import { ApiError, USE_MOCK, mockDelay, request, tokenStorage } from './client';
import { db, userIdFromToken } from './mock/db';
import { rank } from './mock/search';

const withSeller = (listing) => {
  const seller = db.users.find((u) => u._id === listing.sellerId);
  return { ...listing, seller: seller && { _id: seller._id, username: seller.username } };
};

// GET /listings?limit=  ->  annonces les plus récentes
export async function getRecentListings(arg = {}) {
  const { page = 1, limit = 12 } = typeof arg === 'number' ? { limit: arg } : arg;

  if (USE_MOCK) {
    await mockDelay();
    const visibleListings = [...db.listings]
      .filter((l) => l.status !== 'deleted')
      .sort((a, b) => {
        const aSold = a.status === 'sold' ? 1 : 0;
        const bSold = b.status === 'sold' ? 1 : 0;
        if (aSold !== bSold) return aSold - bSold;
        return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
      });

    const total = visibleListings.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    const items = visibleListings.slice(start, start + limit).map(withSeller);

    return { items, total, totalPages };
  }

  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  const res = await request(`/listings?${params}`);

  if (Array.isArray(res)) {
    return {
      items: res,
      total: null,
      totalPages: res.length === limit ? page + 1 : page,
    };
  }
  return res;
}

// GET /recommendations  ->  annonces recommandées pour l'utilisateur connecté
// Côté backend : requêtes Cypher (centres d'intérêt, vendeurs suivis, amis d'amis…).
// Chaque annonce porte un champ "reason" expliquant la recommandation.
// Liste vide si aucun signal : la page d'accueil masque alors la section.
export async function getBrands() {
  if (USE_MOCK) {
    await mockDelay(100);
    return db.brands ?? [];
  }
  return request('/listings/brands', { auth: false });
}

export async function getConditions() {
  if (USE_MOCK) {
    await mockDelay(100);
    return db.conditions ?? [];
  }
  return request('/listings/conditions', { auth: false });
}

export async function getRecommendations(limit = 4) {
  if (USE_MOCK) {
    await mockDelay();
    const me = db.users.find((u) => u._id === userIdFromToken(tokenStorage.get()));
    if (!me) return [];

    // Version simplifiée du score backend (mêmes poids, sans Redis ni prix/fraîcheur)
    const followed = db.follows.filter((f) => f.follower === me._id).map((f) => f.following);
    const likesOf = (userId) => db.likes.filter((l) => l.userId === userId).map((l) => l.listingId);
    const liked = likesOf(me._id);
    const likedListings = db.listings.filter((l) => liked.includes(l._id));
    // Personnes ayant aimé au moins une annonce que j'aime
    const similar = [...new Set(db.likes.filter((l) => l.userId !== me._id && liked.includes(l.listingId)).map((l) => l.userId))];

    const ranked = db.listings
      .filter((l) => l.sellerId !== me._id && !liked.includes(l._id))
      .map((l) => {
        const likers = db.likes.filter((x) => x.listingId === l._id).map((x) => x.userId);
        const social = likers.filter((u) => followed.includes(u)).length;
        const collab = likers.filter((u) => similar.includes(u)).length;
        const affinity = likedListings.filter((x) => x.category === l.category).length
          + likedListings.filter((x) => x.brand === l.brand).length;
        const parts = {
          category: me.interests?.includes(l.category) ? 3 : 0,
          follow: followed.includes(l.sellerId) ? 2 : 0,
          social: 1.5 * Math.min(social, 2) / 2,
          collab: 1.5 * Math.min(collab, 3) / 3,
          affinity: Math.min(affinity, 3) / 3,
        };
        const score = Object.values(parts).reduce((a, b) => a + b, 0);
        if (score === 0) return null;
        const top = Object.keys(parts).reduce((a, b) => (parts[b] > parts[a] ? b : a));
        const seller = db.users.find((u) => u._id === l.sellerId);
        const reason = {
          category: `Vous aimez la catégorie ${l.category}`,
          follow: `Vendu par ${seller?.firstName}, que vous suivez`,
          social: `Aimé par ${social} personne${social > 1 ? 's' : ''} que vous suivez`,
          collab: 'Aimé par des personnes aux goûts proches des vôtres',
          affinity: 'Proche d’annonces que vous avez aimées ou consultées',
        }[top];
        return { ...withSeller(l), reason, score: Math.round(score * 100) / 100 };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score);
    return ranked.slice(0, limit);
  }
  return request(`/recommendations?limit=${limit}`);
}

export async function searchListings({
  q = '',
  category,
  brand,
  condition,
  minPrice,
  maxPrice,
  city,
  sort = 'relevance',
} = {}) {
  if (USE_MOCK) {
    await mockDelay(200);
    const categoryName = db.categories.find((c) => String(c.id) === String(category))?.name;
    const filtered = db.listings.filter(
      (l) =>
        (!category || l.category === categoryName) &&
        (minPrice === undefined || minPrice === '' || l.price >= Number(minPrice)) &&
        (maxPrice === undefined || maxPrice === '' || l.price <= Number(maxPrice)),
    );
    const items = rank(filtered.map(withSeller), q);
    if (sort === 'price_asc') items.sort((a, b) => a.price - b.price);
    else if (sort === 'price_desc') items.sort((a, b) => b.price - a.price);
    else if (sort === 'recent' || !q.trim()) items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return items.slice(0, 60);
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ q, category, brand, condition, minPrice, maxPrice, city, sort })) {
    if (value !== undefined && value !== null && value !== '') params.set(key, value);
  }
  return request(`/listings/search?${params}`);
}

// GET /listings/{id}
export async function getListing(id) {
  if (USE_MOCK) {
    await mockDelay();
    const listing = db.listings.find((l) => l._id === id);
    if (!listing) throw new ApiError('Annonce introuvable', 404);
    return withSeller(listing);
  }
  return request(`/listings/${id}`);
}

// PATCH /listings/{id}  (vendeur uniquement, sauf achat : status -> sold)
export async function updateListing(id, changes) {
  if (USE_MOCK) {
    await mockDelay();
    const listing = db.listings.find((l) => l._id === id);
    if (!listing) throw new ApiError('Annonce introuvable', 404);
    Object.assign(listing, changes);
    return withSeller(listing);
  }
  return request(`/listings/${id}`, { method: 'PATCH', body: changes });
}

// DELETE /listings/{id}  ->  204 (suppression logique côté backend)
export async function deleteListing(id) {
  if (USE_MOCK) {
    await mockDelay();
    const listing = db.listings.find((l) => l._id === id);
    if (!listing) throw new ApiError('Annonce introuvable', 404);
    if (listing.sellerId !== userIdFromToken(tokenStorage.get())) {
      throw new ApiError("Vous n'êtes pas le vendeur de cette annonce", 403);
    }
    listing.status = 'deleted';
    return null;
  }
  return request(`/listings/${id}`, { method: 'DELETE' });
}

// POST /listings (connecté)
export async function createListing(data) {
  if (USE_MOCK) throw new ApiError('Publication indisponible en mode mock (VITE_USE_MOCK=false)', 0);
  return request('/listings', { method: 'POST', body: data });
}
