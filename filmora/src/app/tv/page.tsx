import Hero from "@/components/Hero";
import MovieRow from "@/components/MovieRow";
import { getVerifiedCatalog } from "@/lib/verifiedCatalog";
import { siteConfig } from "@/lib/config";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `TV Shows & Series — Watch Online Free | ${siteConfig.name}`,
  description: `Stream TMDB-verified TV series and shows available in the ${siteConfig.name} library.`,
  alternates: { canonical: `${siteConfig.url}/tv` },
};

export default async function TVPage() {
  let series = [] as Awaited<ReturnType<typeof getVerifiedCatalog>>;
  try {
    series = (await getVerifiedCatalog()).filter((i) => i.isWebSeries);
  } catch {
    series = [];
  }

  const hero = series.filter((i) => i.backdrop_path).slice(0, 8);
  const topRated = [...series].sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0)).slice(0, 24);
  const drama = series.filter((i) => i.genre_ids.includes(18)).slice(0, 24);
  const scifi = series.filter((i) => i.genre_ids.includes(10765)).slice(0, 24);

  return (
    <main className="min-h-screen pb-24 overflow-x-hidden">
      <h1 className="sr-only">TV Shows | {siteConfig.name}</h1>
      {hero.length > 0 && <Hero movies={hero} />}

      <div className="relative z-20 mt-6 space-y-6 md:space-y-10">
        {series.length > 0 && <MovieRow title="Popular TV Shows" movies={series.slice(0, 24)} />}
        {topRated.length > 0 && <MovieRow title="Top Rated" movies={topRated} />}
        {drama.length > 0 && <MovieRow title="Drama Series" movies={drama} />}
        {scifi.length > 0 && <MovieRow title="Sci-Fi & Fantasy" movies={scifi} />}
      </div>
    </main>
  );
}
