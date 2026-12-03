import MovieRow from "@/components/MovieRow";
import { getVerifiedCatalog } from "@/lib/verifiedCatalog";
import { siteConfig } from "@/lib/config";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Web Series — Watch Online Free in HD | ${siteConfig.name}`,
  description: `Binge TMDB-verified web series and TV shows available in the ${siteConfig.name} library.`,
  alternates: { canonical: `${siteConfig.url}/webseries` },
};

export default async function WebSeriesPage() {
  let series = [] as Awaited<ReturnType<typeof getVerifiedCatalog>>;
  try {
    series = (await getVerifiedCatalog()).filter((i) => i.isWebSeries);
  } catch {
    series = [];
  }

  const latest2026 = series.filter((i) => i.isNew2026).slice(0, 24);
  const hindiSeries = series.filter((i) => i.isBollywood || i.original_language === "hi").slice(0, 24);
  const englishSeries = series.filter((i) => i.isHollywood || i.original_language === "en").slice(0, 24);
  const dramaCrime = series.filter((i) => i.genre_ids.includes(18) || i.genre_ids.includes(80)).slice(0, 24);
  const topRated = [...series].sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0)).slice(0, 24);

  return (
    <main className="min-h-screen pb-24 overflow-x-hidden pt-28">
      <div className="mb-8 px-4 sm:px-6 lg:px-10">
        <span className="glow-pill inline-flex rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-[0.22em] text-accent">
          Verified Library · HD &amp; 4K
        </span>
        <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-5xl text-white">
          Web Series
        </h1>
        <p className="mt-2 text-sm text-gray-400">
          Every series here is verified with TMDB and ready to stream instantly.
        </p>
      </div>

      <div className="space-y-6 md:space-y-10">
        {latest2026.length > 0 && <MovieRow title="2026 & New Series" movies={latest2026} />}
        {series.length > 0 && <MovieRow title="Latest Web Series" movies={series.slice(0, 24)} />}
        {hindiSeries.length > 0 && <MovieRow title="Hindi Web Series" movies={hindiSeries} />}
        {englishSeries.length > 0 && <MovieRow title="English & Global Series" movies={englishSeries} />}
        {dramaCrime.length > 0 && <MovieRow title="Drama & Crime" movies={dramaCrime} />}
        {topRated.length > 0 && <MovieRow title="Top Rated Series" movies={topRated} />}
      </div>
    </main>
  );
}
