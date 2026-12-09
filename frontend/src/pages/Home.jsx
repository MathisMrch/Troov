import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getRecentListings, getRecommendations } from '../api/listings';
import ListingGrid from '../components/ListingGrid';
import Spinner from '../components/Spinner';
import { useAuth } from '../context/AuthContext';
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

function Pagination({ page, totalPages, onPageChange, disabled }) {
  if (totalPages <= 1) return null;

  return (
    <nav
      aria-label="Pagination des annonces récentes"
      className="flex items-center justify-between border-t border-slate-200 pt-4"
    >
      <button
        type="button"
        onClick={() => onPageChange(page - 1)}
        disabled={disabled || page <= 1}
        className="btn border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Précédent
      </button>

      <span className="text-sm text-slate-600">
        Page <strong className="font-semibold text-slate-900">{page}</strong> sur{' '}
        <strong className="font-semibold text-slate-900">{totalPages}</strong>
      </span>

      <button
        type="button"
        onClick={() => onPageChange(page + 1)}
        disabled={disabled || page >= totalPages}
        className="btn border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Suivant
      </button>
    </nav>
  );
}

export default function Home() {
  const { user } = useAuth();
  const [recent, setRecent] = useState(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [recommended, setRecommended] = useState(null);

  const recentSectionRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingRecent(true);

    getRecentListings({ page, limit: PAGE_SIZE })
      .then((payload) => {
        if (cancelled) return;
        const items = Array.isArray(payload) ? payload : (payload?.items ?? []);
        const pages = Array.isArray(payload)
          ? (payload.length === PAGE_SIZE ? page + 1 : page)
          : (payload?.totalPages ?? 1);

        setRecent(items);
        setTotalPages(Math.max(1, pages));
      })
      .catch(() => {
        if (!cancelled) {
          setRecent([]);
          setTotalPages(1);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRecent(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page]);

  useEffect(() => {
    if (!user) {
      setRecommended(null);
      return;
    }
    getRecommendations()
      .then((res) => setRecommended(Array.isArray(res) ? res : (res?.items ?? [])))
      .catch(() => setRecommended([]));
  }, [user]);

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
        <Hero />
      )}

      {user && (
        <Section
          title="Recommandé pour vous"
          subtitle="D’après vos centres d’intérêt et les vendeurs que vous suivez"
        >
          {recommended ? (
            <ListingGrid
              listings={recommended}
              emptyMessage="Suivez des vendeurs ou ajoutez des centres d’intérêt pour recevoir des recommandations."
            />
          ) : (
            <Spinner />
          )}
        </Section>
      )}

      <Section title="Annonces récentes" sectionRef={recentSectionRef}>
        {recent ? (
          <>
            <ListingGrid listings={recent} />
            <Pagination
              page={page}
              totalPages={totalPages}
              onPageChange={handlePageChange}
              disabled={loadingRecent}
            />
          </>
        ) : (
          <Spinner />
        )}
      </Section>
    </div>
  );
}