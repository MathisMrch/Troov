
import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  getUserFavorites,
  addFavorite,
  removeFavorite
} from '../api/users';

const FavoritesContext = createContext(null);

export function FavoritesProvider({ children }) {
  const { user } = useAuth();

  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);

  // Charger les favoris de l'utilisateur connecté
  useEffect(() => {
    let cancelled = false;

    setFavorites([]);
    setLoading(true);

    if (!user?._id) {
      setLoading(false);
      return;
    }

    getUserFavorites(user._id)
      .then((data) => {
        if (!cancelled) setFavorites(data);
      })
      .catch(console.error)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?._id]);

  // Vérifier si un produit est déjà aimé
  const isFavorite = (productId) => {
    return favorites.some((item) => item._id === productId);
  };

  // Ajouter ou supprimer un favori
  const toggleFavorite = async (listing) => {
    if (!user) return;

    if (isFavorite(listing._id)) {
      await removeFavorite(listing._id);

      setFavorites((prev) =>
        prev.filter((item) => item._id !== listing._id)
      );
    } else {
      await addFavorite(listing._id);

      setFavorites((prev) =>
        prev.some((item) => item._id === listing._id)
          ? prev
          : [...prev, listing]
      );
    }
  };

  return (
    <FavoritesContext.Provider
      value={{ favorites, isFavorite, toggleFavorite, loading }}
    >
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  return useContext(FavoritesContext);
}
