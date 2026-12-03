import MovieRow from "@/components/MovieRow";
import { getVerifiedCatalog } from "@/lib/verifiedCatalog";
import { siteConfig } from "@/lib/config";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `K-Drama in Hindi — Watch Korean Series Free | ${siteConfig.name}`,
  description: `TMDB-verified Korean dramas and movies available in the ${siteConfig.name} library.`,
  alternates: { canonical: `${siteConfig.url}/kdrama` },
};

export default async function KDramaPage() {
  let items = [] as Awaited<ReturnType<typeof getVerifiedCatalog>>;
  try {
    items = (await getVerifiedCatalog()).filter((i) => i.isKDrama);
  } catch {
    items = [];
  }

  const kSeries = items.filter((i) => i.isWebSeries);
  const kMovies = items.filter((i) => !i.isWebSeries);
  const topRated = [...items].sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0));

  return (
    <main className="min-h-screen overflow-x-hidden pb-24 pt-28">
      <div className="mb-8 px-4 sm:px-6 lg:px-10">
        <span className="glow-pill inline-flex rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-[0.22em] text-accent">
          Korean · TMDB Verified
        </span>
        <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-5xl text-white">
          K-Drama
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-gray-400">
          Verified Korean dramas and movies currently available in our streaming library.
        </p>
      </div>

      {items.length > 0 ? (
        <div className="space-y-6 md:space-y-10">
          {kSeries.length > 0 && <MovieRow title="Korean Drama Series" movies={kSeries} />}
          {kMovies.length > 0 && <MovieRow title="Korean Movies" movies={kMovies} />}
          {topRated.length > 0 && <MovieRow title="Top Rated K-Drama" movies={topRated} />}
        </div>
      ) : (
        <div className="mx-auto max-w-xl px-6 py-16 text-center">
          <div className="mirror-glass rounded-3xl border border-white/15 p-8">
            <h2 className="text-lg font-bold text-white">No K-Drama indexed yet</h2>
            <p className="mt-2 text-sm text-gray-400">
              Only titles available in the movie API appear here so every video plays without error.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
