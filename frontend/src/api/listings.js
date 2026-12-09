// Annonces et recommandations — routes FastAPI : /listings, /recommendations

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
export async function getRecommendations(limit = 4) {
  if (USE_MOCK) {
    await mockDelay();
    const me = db.users.find((u) => u._id === userIdFromToken(tokenStorage.get()));
    if (!me) return [];

    const followed = db.follows.filter((f) => f.follower === me._id).map((f) => f.following);
    const liked = db.likes.filter((l) => l.userId === me._id).map((l) => l.listingId);

    return db.listings
      .filter((l) => l.sellerId !== me._id && !liked.includes(l._id))
      .map((l) => {
        const fromFollowed = followed.includes(l.sellerId);
        const fromInterest = me.interests?.includes(l.category);
        if (!fromFollowed && !fromInterest) return null;
        const seller = db.users.find((u) => u._id === l.sellerId);
        const reason = fromFollowed
          ? `Vendu par ${seller.firstName}, que vous suivez`
          : `Vous aimez la catégorie ${l.category}`;
        return { ...withSeller(l), reason, score: (fromFollowed ? 2 : 0) + (fromInterest ? 1 : 0) };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }
  return request(`/recommendations?limit=${limit}`);
}

// GET /listings/search?q=&category=&minPrice=&maxPrice=&sort=
// Recherche intelligente (titre, marque, catégorie, état, ville, description) + filtres + tri.
// sort : relevance (défaut) | price_asc | price_desc | recent
export async function searchListings({ q = '', category, minPrice, maxPrice, sort = 'relevance' } = {}) {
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
  for (const [key, value] of Object.entries({ q, category, minPrice, maxPrice, sort })) {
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

// PATCH /listings/{id}  (vendeur uniquement)
export async function updateListing(id, changes) {
  if (USE_MOCK) {
    await mockDelay();
    const listing = db.listings.find((l) => l._id === id);
    if (!listing) throw new ApiError('Annonce introuvable', 404);
    if (listing.sellerId !== userIdFromToken(tokenStorage.get())) {
      throw new ApiError("Vous n'êtes pas le vendeur de cette annonce", 403);
    }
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

export async function createListing(data) {
  if (USE_MOCK) throw new ApiError('Publication indisponible en mode mock (VITE_USE_MOCK=false)', 0);
  return request('/listings', { method: 'POST', body: data });
}

export const getBrands = () => request('/brands');
export const getConditions = () => request('/conditions');