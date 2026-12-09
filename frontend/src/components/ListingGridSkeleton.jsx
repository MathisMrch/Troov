// Cartes grisées affichées pendant le chargement : même grille et même hauteur que
// ListingGrid / ListingCard, pour que la page ne se décale pas quand les données arrivent.
export default function ListingGridSkeleton({ count = 4 }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-busy="true">
      {Array.from({ length: count }, (_, i) => (
        <article key={i} className="card flex animate-pulse flex-col overflow-hidden">
          <div className="h-36 bg-slate-200" />
          <div className="flex flex-1 flex-col gap-3 p-4">
            <div className="flex justify-between gap-3">
              <div className="h-4 w-2/3 rounded bg-slate-200" />
              <div className="h-4 w-10 rounded bg-slate-200" />
            </div>
            <div className="h-3 w-full rounded bg-slate-100" />
            <div className="h-3 w-4/5 rounded bg-slate-100" />
            <div className="h-5 w-3/4 rounded-md bg-indigo-50" />
            <div className="mt-auto h-3 w-1/2 rounded bg-slate-100" />
          </div>
        </article>
      ))}
    </div>
  );
}
