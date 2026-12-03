"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Film, Sparkles, Tv, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

interface ReleaseItem {
  id: number;
  mediaType: "movie" | "tv";
  title: string;
  year: number | null;
  releaseDate: string | null;
  quality: string | null;
  language: string | null;
  isNew2026: boolean;
  rating: number | null;
  poster: string | null;
  watchUrl: string;
}

const SEEN_KEY = "mb_seen_release_ids";
const CACHE_KEY = "mb_upcoming_cache_v2";

export default function ReleaseNotifications() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ReleaseItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;

    const applyItems = (list: ReleaseItem[]) => {
      if (!active) return;
      setItems(list);
      try {
        const raw = localStorage.getItem(SEEN_KEY);
        const seen = new Set<string>(raw ? JSON.parse(raw) : []);
        const unread = list.filter((i) => !seen.has(`${i.mediaType}:${i.id}`)).length;
        setUnreadCount(unread);
      } catch {
        setUnreadCount(Math.min(list.length, 5));
      }
    };

    try {
      const cached = sessionStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as { at: number; items: ReleaseItem[] };
        if (Date.now() - parsed.at < 120_000 && Array.isArray(parsed.items)) {
          applyItems(parsed.items);
          return () => { active = false; };
        }
      }
    } catch {
      // ignore
    }

    fetch("/api/app/upcoming")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list: ReleaseItem[] = Array.isArray(d?.items) ? d.items : Array.isArray(d?.movies) ? d.movies : [];
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), items: list }));
        } catch {
          // ignore
        }
        applyItems(list);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next && items.length > 0) {
      setUnreadCount(0);
      try {
        const keys = items.map((i) => `${i.mediaType}:${i.id}`);
        localStorage.setItem(SEEN_KEY, JSON.stringify(keys));
      } catch {
        // ignore
      }
    }
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="New Releases & Notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition-all hover:border-accent/60 hover:bg-white/15 hover:shadow-[0_0_16px_var(--accent-glow)]"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[9px] font-black text-black shadow-[0_0_10px_var(--accent-glow)] animate-pulse">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className="mirror-glass fixed sm:absolute right-3 sm:right-0 top-16 sm:top-12 z-[120] w-[calc(100vw-24px)] sm:w-96 max-h-[75vh] overflow-hidden rounded-2xl border border-white/20 bg-black/85 backdrop-blur-2xl shadow-[0_24px_60px_rgba(0,0,0,0.85),0_0_30px_var(--accent-glow)]"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-accent" />
                <span className="text-xs font-black uppercase tracking-wider text-white">
                  Latest Releases &amp; 2026 Drops
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full p-1 text-gray-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto divide-y divide-white/[0.06]">
              {items.length === 0 ? (
                <div className="p-6 text-center text-xs text-gray-400">
                  No new releases detected yet. Check back soon!
                </div>
              ) : (
                items.map((item) => (
                  <Link
                    key={`${item.mediaType}-${item.id}`}
                    href={item.watchUrl || `/watch/${item.mediaType}/${item.id}`}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 p-3 transition-colors hover:bg-white/[0.08]"
                  >
                    <div className="h-14 w-10 flex-none overflow-hidden rounded-lg border border-white/10 bg-white/5">
                      {item.poster ? (
                        <img
                          src={item.poster}
                          alt={item.title}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-white/30">
                          {item.mediaType === "tv" ? <Tv className="h-4 w-4" /> : <Film className="h-4 w-4" />}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {item.isNew2026 && (
                          <span className="rounded bg-accent px-1.5 py-0.5 text-[9px] font-black uppercase text-black shadow-[0_0_8px_var(--accent-glow)]">
                            2026 NEW
                          </span>
                        )}
                        <span className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[9px] font-bold uppercase text-gray-300">
                          {item.mediaType === "tv" ? "Web Series" : "Movie"}
                        </span>
                        {item.quality && (
                          <span className="text-[9px] font-bold text-cyan-300">{item.quality}</span>
                        )}
                      </div>
                      <p className="mt-1 truncate text-xs font-bold text-white">{item.title}</p>
                      <p className="text-[10px] text-gray-400">
                        {item.releaseDate || item.year || "Verified"} {item.language ? `· ${item.language}` : ""}
                      </p>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
