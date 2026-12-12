
import { ApiError, USE_MOCK, mockDelay, request, tokenStorage } from './client';
import { db, publicUser, save, userIdFromToken } from './mock/db';

const currentUserId = () => userIdFromToken(tokenStorage.get());

export async function getUser(id) {
  if (USE_MOCK) {
    await mockDelay();
    const user = db.users.find((u) => u._id === id);
    if (!user) throw new ApiError('Utilisateur introuvable', 404);
    return {
      ...publicUser(user),
      followersCount: db.follows.filter((f) => f.following === id).length,
      followingCount: db.follows.filter((f) => f.follower === id).length,
      listingsCount: db.listings.filter((l) => l.sellerId === id).length,
      isFollowing: db.follows.some((f) => f.follower === currentUserId() && f.following === id),
    };
  }
  return request(`/users/${id}`);
}

export async function updateMe(changes) {
  return request('/users/me', { method: 'PATCH', body: changes });
}

export async function getUserListings(id) {
  if (USE_MOCK) {
    await mockDelay();
    return db.listings.filter((l) => l.sellerId === id);
  }
  return request(`/users/${id}/listings`);
}

export async function getUserFavorites(id) {
  if (USE_MOCK) {
    await mockDelay();
    const ids = db.likes.filter((l) => l.userId === id).map((l) => l.listingId);
    return db.listings.filter((l) => ids.includes(l._id));
  }
  return request(`/users/${id}/favorites`);
}

export async function followUser(id) {
  if (USE_MOCK) {
    await mockDelay(150);
    const me = currentUserId();
    if (!db.follows.some((f) => f.follower === me && f.following === id)) {
      db.follows.push({ follower: me, following: id });
      save();
    }
    return null;
  }
  return request(`/users/${id}/follow`, { method: 'POST' });
}

export async function unfollowUser(id) {
  if (USE_MOCK) {
    await mockDelay(150);
    const me = currentUserId();
    db.follows = db.follows.filter((f) => !(f.follower === me && f.following === id));
    save();
    return null;
  }
  return request(`/users/${id}/follow`, { method: 'DELETE' });
}
export async function addFavorite(productId) {
  if (USE_MOCK) {
    await mockDelay(150);
    const me = currentUserId();

    if (!db.likes.some(
      (l) => l.userId === me && l.listingId === productId
    )) {
      db.likes.push({
        userId: me,
        listingId: productId
      });
      save();
    }

    return null;
  }

  return request(`/users/me/favorites/${productId}`, {
    method: 'POST'
  });
}

export async function removeFavorite(productId) {
  if (USE_MOCK) {
    await mockDelay(150);
    const me = currentUserId();

    db.likes = db.likes.filter(
      (l) => !(l.userId === me && l.listingId === productId)
    );

    save();
    return null;
  }

  return request(`/users/me/favorites/${productId}`, {
    method: 'DELETE'
  });
}