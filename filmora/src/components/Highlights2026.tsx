"use client";

import React from "react";
import Link from "next/link";
import { Flame, Play, Sparkles, Star, Tv, Film } from "lucide-react";
import type { VerifiedItem } from "@/lib/verifiedCatalog";

export default function Highlights2026({ items }: { items: VerifiedItem[] }) {
  if (!items || items.length === 0) return null;

  return (
    <section className="relative z-30 mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10 pt-2 pb-4">
      <div className="mirror-glass rounded-3xl border border-white/15 p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/20 text-accent shadow-[0_0_18px_var(--accent-glow)]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                  2026 &amp; Latest Highlights
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-black shadow-[0_0_12px_var(--accent-glow)]">
                  <Flame className="h-3 w-3 fill-black" /> Live API
                </span>
              </div>
              <p className="text-[11px] text-gray-400">
                TMDB-verified movies &amp; web series freshly added to the library
              </p>
            </div>
          </div>
        </div>

        <div
          className="flex gap-3.5 overflow-x-auto pb-1"
          style={{ scrollbarWidth: "none" }}
        >
          {items.slice(0, 12).map((item) => {
            const title = item.title || item.name || "Untitled";
            const img = item.backdrop_path
              ? `https://image.tmdb.org/t/p/w780${item.backdrop_path}`
              : item.poster_path
                ? `https://image.tmdb.org/t/p/w500${item.poster_path}`
                : null;
            const href = `/watch/${item.media_type}/${item.id}${item.apiId ? `?apiId=${encodeURIComponent(item.apiId)}` : ""}`;

            return (
              <Link
                key={`${item.media_type}-${item.id}`}
                href={href}
                className="mirror-card group relative flex-none w-64 sm:w-72 rounded-2xl"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-black/50">
                  {img && (
                    <img
                      src={img}
                      alt={title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/35 to-transparent" />

                  <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
                    {item.isNew2026 && (
                      <span className="rounded-md bg-accent px-1.5 py-0.5 text-[9px] font-black uppercase text-black shadow-[0_0_10px_var(--accent-glow)]">
                        2026
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-black/60 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white backdrop-blur-sm">
                      {item.media_type === "tv" ? <Tv className="h-2.5 w-2.5 text-cyan-300" /> : <Film className="h-2.5 w-2.5 text-amber-300" />}
                      {item.media_type === "tv" ? "Series" : "Movie"}
                    </span>
                    {item.quality && (
                      <span className="rounded-md border border-cyan-400/35 bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200">
                        {item.quality}
                      </span>
                    )}
                  </div>

                  {item.vote_average ? (
                    <div className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-yellow-300">
                      <Star className="h-2.5 w-2.5 fill-yellow-400 text-yellow-400" />
                      {item.vote_average.toFixed(1)}
                    </div>
                  ) : null}

                  <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-extrabold text-white drop-shadow">
                        {title}
                      </h3>
                      <p className="truncate text-[10px] text-gray-300">
                        {item.yearNum || ""} {item.language ? `· ${item.language}` : ""}
                      </p>
                    </div>
                    <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-white text-black shadow-lg transition-transform duration-200 group-hover:scale-110">
                      <Play className="ml-0.5 h-3.5 w-3.5 fill-black" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
