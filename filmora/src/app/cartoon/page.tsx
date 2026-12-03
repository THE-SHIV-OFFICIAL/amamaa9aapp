import MovieRow from "@/components/MovieRow";
import { getVerifiedCatalog } from "@/lib/verifiedCatalog";
import { siteConfig } from "@/lib/config";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Cartoon & Anime — Watch Free in HD | ${siteConfig.name}`,
  description: `TMDB-verified cartoons, anime and animated movies available in the ${siteConfig.name} library.`,
  alternates: { canonical: `${siteConfig.url}/cartoon` },
};

export default async function CartoonPage() {
  let items = [] as Awaited<ReturnType<typeof getVerifiedCatalog>>;
  try {
    items = (await getVerifiedCatalog()).filter((i) => i.isCartoonAnime);
  } catch {
    items = [];
  }

  const animatedMovies = items.filter((i) => !i.isWebSeries);
  const animatedSeries = items.filter((i) => i.isWebSeries);
  const anime = items.filter((i) => i.original_language === "ja" || /anime/i.test(i.title || ""));
  const topRated = [...items].sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0));

  return (
    <main className="min-h-screen pb-24 overflow-x-hidden pt-28">
      <div className="px-4 sm:px-6 lg:px-10 mb-8">
        <span className="glow-pill inline-flex rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-[0.22em] text-accent">
          Animation &amp; Anime · TMDB Verified
        </span>
        <h1 className="mt-4 text-3xl md:text-5xl font-black tracking-tight text-white">
          Cartoon &amp; Anime
        </h1>
        <p className="mt-2 text-sm text-gray-400">
          Verified animated movies, cartoon series and anime ready to play in HD.
        </p>
      </div>

      {items.length > 0 ? (
        <div className="space-y-6 md:space-y-10">
          {animatedMovies.length > 0 && <MovieRow title="Cartoon & Animated Movies" movies={animatedMovies} />}
          {animatedSeries.length > 0 && <MovieRow title="Cartoon Series" movies={animatedSeries} />}
          {anime.length > 0 && <MovieRow title="Anime Picks" movies={anime} />}
          {topRated.length > 0 && <MovieRow title="Top Rated Animation" movies={topRated} />}
        </div>
      ) : (
        <div className="mx-auto max-w-xl px-6 py-16 text-center">
          <div className="mirror-glass rounded-3xl border border-white/15 p-8">
            <h2 className="text-lg font-bold text-white">No Cartoon or Anime indexed yet</h2>
            <p className="mt-2 text-sm text-gray-400">
              Only titles available in the movie API appear here so every video plays without error.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
