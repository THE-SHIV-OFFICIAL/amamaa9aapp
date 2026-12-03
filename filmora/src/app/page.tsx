import Hero from "@/components/Hero";
import MovieRow from "@/components/MovieRow";
import RecentlyPlayedRow from "@/components/RecentlyPlayedRow";
import Highlights2026 from "@/components/Highlights2026";
import { getHomeSections } from "@/lib/verifiedCatalog";
import { siteConfig } from "@/lib/config";
import type { Metadata } from "next";
import Link from "next/link";
import { Film, Tv, Sparkles, Clapperboard, Bookmark, Flame } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: {
    canonical: siteConfig.url,
  },
};

export default async function Home() {
  let sections;
  try {
    sections = await getHomeSections();
  } catch {
    sections = {
      hero: [],
      highlights2026: [],
      latestAll: [],
      bollywood: [],
      hollywood: [],
      south: [],
      webseries: [],
      kdrama: [],
      cartoonAnime: [],
      topRated: [],
      totalVerified: 0,
    };
  }

  return (
    <main className="min-h-screen pb-24 overflow-x-hidden">
      <h1 className="sr-only">
        {siteConfig.name} | Watch Verified Movies, Web Series, K-Drama &amp; Anime Free
      </h1>

      {sections.hero.length > 0 && <Hero movies={sections.hero} />}

      {/* Mirror-Glass Quick Category Rail */}
      <nav
        className="relative z-30 mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10 mt-4 mb-2 flex items-center gap-2.5 overflow-x-auto pb-2"
        style={{ scrollbarWidth: "none" }}
        aria-label="Quick categories"
      >
        <Link href="/movies" className="glow-pill inline-flex flex-none items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white">
          <Film className="h-3.5 w-3.5 text-amber-400" /> Movies
        </Link>
        <Link href="/webseries" className="glow-pill inline-flex flex-none items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white">
          <Tv className="h-3.5 w-3.5 text-cyan-400" /> Web Series
        </Link>
        <Link href="/kdrama" className="glow-pill inline-flex flex-none items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white">
          <Sparkles className="h-3.5 w-3.5 text-pink-400" /> K-Drama
        </Link>
        <Link href="/cartoon" className="glow-pill inline-flex flex-none items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white">
          <Clapperboard className="h-3.5 w-3.5 text-emerald-400" /> Cartoon &amp; Anime
        </Link>
        <Link href="/tv" className="glow-pill inline-flex flex-none items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white">
          <Flame className="h-3.5 w-3.5 text-orange-400" /> TV Shows
        </Link>
        <Link href="/watchlist" className="glow-pill inline-flex flex-none items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-white">
          <Bookmark className="h-3.5 w-3.5 text-purple-400" /> My List
        </Link>
      </nav>

      {/* 2026 & Latest Verified API Highlights */}
      <Highlights2026 items={sections.highlights2026} />

      <div className="relative z-20 mt-4 space-y-6 md:space-y-10">
        <RecentlyPlayedRow />
        {sections.latestAll.length > 0 && (
          <MovieRow title="Latest Added" movies={sections.latestAll} />
        )}
        {sections.bollywood.length > 0 && (
          <MovieRow title="Bollywood Blockbusters" movies={sections.bollywood} />
        )}
        {sections.hollywood.length > 0 && (
          <MovieRow title="Hollywood Hits" movies={sections.hollywood} />
        )}
        {sections.south.length > 0 && (
          <MovieRow title="South Indian Cinema" movies={sections.south} />
        )}
        {sections.webseries.length > 0 && (
          <MovieRow title="Popular Web Series" movies={sections.webseries} seeAllUrl="/webseries" />
        )}
        {sections.kdrama.length > 0 && (
          <MovieRow title="K-Drama" movies={sections.kdrama} seeAllUrl="/kdrama" />
        )}
        {sections.cartoonAnime.length > 0 && (
          <MovieRow title="Cartoon & Anime" movies={sections.cartoonAnime} seeAllUrl="/cartoon" />
        )}
        {sections.topRated.length > 0 && (
          <MovieRow title="Top Rated" movies={sections.topRated} />
        )}

        {sections.totalVerified === 0 && (
          <div className="mx-auto max-w-xl px-6 py-20 text-center">
            <div className="mirror-glass rounded-3xl border border-white/15 p-8">
              <h2 className="text-xl font-black text-white">Library is syncing</h2>
              <p className="mt-2 text-sm text-gray-400">
                Verified titles from the movie API are loading. Please refresh in a moment or use Search.
              </p>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
