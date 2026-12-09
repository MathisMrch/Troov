import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { tokenStorage } from '../api/client';
import { getRecentListings, getRecommendations } from '../api/listings';
import ListingGrid from '../components/ListingGrid';
import ListingGridSkeleton from '../components/ListingGridSkeleton';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { displayName } from '../utils';

const PAGE_SIZE = 12;

function Section({ title, subtitle, children, sectionRef }) {
  return (
    <section ref={sectionRef} className="scroll-mt-6 space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function Hero() {
  return (
    <section className="rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 px-6 py-12 text-white sm:px-12">
      <h1 className="max-w-2xl text-3xl font-bold sm:text-4xl">
        Achetez et vendez entre personnes de confiance
      </h1>
      <p className="mt-3 max-w-xl text-indigo-100">
        Suivez des vendeurs, enregistrez vos annonces favorites et recevez des recommandations
        basées sur vos centres d’intérêt et votre réseau.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/inscription" className="btn bg-white text-indigo-700 hover:bg-indigo-50">
          Créer un compte
        </Link>
        <Link to="/connexion" className="btn border border-white/40 text-white hover:bg-white/10">
          Se connecter
        </Link>
      </div>
    </section>
  );
}

const RECO_COUNT = 4;
const ALL_SKELETON_COUNT = 8; // cartes grisées de « Toutes les annonces » pendant le chargement

export default function Home() {
  
  const { user, loading } = useAuth();
  const { favorites } = useFavorites();
  // Le token suffit pour lancer les recommandations : inutile d'attendre la réponse de /auth/me
  const token = tokenStorage.get();
  // null = en cours de chargement ; les deux sections s'affichent ensemble
  const [home, setHome] = useState(null);

  // Les deux requêtes partent en parallèle ; on attend les deux réponses avant d'afficher.
  // Une erreur sur l'une n'empêche pas d'afficher l'autre.
  useEffect(() => {
    setHome(null);
    let cancelled = false; // ignore une réponse arrivée après une déconnexion / un changement de compte
    Promise.all([
      getRecentListings(100).catch(() => []),
      token ? getRecommendations(RECO_COUNT).catch(() => []) : [],
    ]).then(([all, recommended]) => {
      if (!cancelled) setHome({ all, recommended });
    });
    return () => {
      cancelled = true;
    };
  }, [token, favorites]);

  const loadingPage = home === null;

  const handlePageChange = (nextPage) => {
    if (nextPage < 1 || nextPage > totalPages || nextPage === page) return;
    setPage(nextPage);
    recentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-12">
      {user ? (
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bonjour {displayName(user)} 👋</h1>
          <p className="text-slate-500">Voici ce qui pourrait vous intéresser aujourd’hui.</p>
        </div>
      ) : (
        !loading && <Hero />
      )}

      {/* Cartes grisées pendant le chargement, puis les recommandations ;
          section masquée s'il n'y en a aucune */}
      {token && (loadingPage || home.recommended.length > 0) && (
        <Section
          title="Recommandé pour vous"
          subtitle="D’après vos centres d’intérêt, vos favoris et les vendeurs que vous suivez"
        >
          {loadingPage ? (
            <ListingGridSkeleton count={RECO_COUNT} />
          ) : (
            <ListingGrid listings={home.recommended} />
          )}
        </Section>
      )}

      <Section title="Toutes les annonces" subtitle="Les plus récentes en premier">
        {loadingPage ? (
          <ListingGridSkeleton count={ALL_SKELETON_COUNT} />
        ) : (
          <ListingGrid listings={home.all} />
        )}
      </Section>
    </div>
  );
}