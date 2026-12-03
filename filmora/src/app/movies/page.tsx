import Hero from "@/components/Hero";
import MovieRow from "@/components/MovieRow";
import { getVerifiedCatalog } from "@/lib/verifiedCatalog";
import { siteConfig } from "@/lib/config";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Movies — Bollywood, Hollywood & South Indian HD | ${siteConfig.name}`,
  description: `Watch TMDB-verified Bollywood, Hollywood and South Indian movies available in the ${siteConfig.name} library.`,
  alternates: { canonical: `${siteConfig.url}/movies` },
};

export default async function MoviesPage() {
  let items = [] as Awaited<ReturnType<typeof getVerifiedCatalog>>;
  try {
    items = (await getVerifiedCatalog()).filter((i) => !i.isWebSeries);
  } catch {
    items = [];
  }

  const hero = items.filter((i) => i.backdrop_path).slice(0, 8);
  const latest2026 = items.filter((i) => i.isNew2026).slice(0, 24);
  const bollywood = items.filter((i) => i.isBollywood).slice(0, 24);
  const hollywood = items.filter((i) => i.isHollywood).slice(0, 24);
  const south = items.filter((i) => i.isSouth).slice(0, 24);
  const action = items.filter((i) => i.genre_ids.includes(28)).slice(0, 24);
  const topRated = [...items].sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0)).slice(0, 24);

  return (
    <main className="min-h-screen pb-24 overflow-x-hidden">
      <h1 className="sr-only">Movies | {siteConfig.name}</h1>
      {hero.length > 0 && <Hero movies={hero} />}

      <div className="relative z-20 mt-6 space-y-6 md:space-y-10">
        {latest2026.length > 0 && <MovieRow title="2026 & New Movies" movies={latest2026} />}
        {items.length > 0 && <MovieRow title="Latest Movies" movies={items.slice(0, 24)} />}
        {bollywood.length > 0 && <MovieRow title="Bollywood" movies={bollywood} />}
        {hollywood.length > 0 && <MovieRow title="Hollywood" movies={hollywood} />}
        {south.length > 0 && <MovieRow title="South Indian Cinema" movies={south} />}
        {action.length > 0 && <MovieRow title="Action Blockbusters" movies={action} />}
        {topRated.length > 0 && <MovieRow title="Top Rated Movies" movies={topRated} />}
      </div>
    </main>
  );
}
