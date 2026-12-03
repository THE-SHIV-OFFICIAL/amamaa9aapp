"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { siteConfig } from "@/lib/config";

const DURATION = 1150;

export default function SplashScreen() {
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const fullName = (siteConfig.name || "MOVIE BOX").trim();

  useEffect(() => {
    if (window.location.pathname.startsWith("/admin")) return;
    if (window.location.pathname.startsWith("/watch")) return;
    if (/MovieBoxApp/i.test(navigator.userAgent || "")) return;
    try {
      if (sessionStorage.getItem("splash-shown")) return;
    } catch {
      // ignore
    }

    setVisible(true);
    const start = Date.now();
    const tick = setInterval(() => {
      const elapsed = Date.now() - start;
      setProgress(Math.min((elapsed / DURATION) * 100, 100));
    }, 30);

    const timer = setTimeout(() => {
      clearInterval(tick);
      setProgress(100);
      setVisible(false);
      try {
        sessionStorage.setItem("splash-shown", "1");
      } catch {
        // ignore
      }
    }, DURATION);

    return () => {
      clearTimeout(timer);
      clearInterval(tick);
    };
  }, []);

  const dismiss = () => {
    setVisible(false);
    try {
      sessionStorage.setItem("splash-shown", "1");
    } catch {
      // ignore
    }
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          onClick={dismiss}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.04 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="fixed inset-0 z-[99999] flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#04070f]"
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 55% 45% at 50% 45%, rgba(255,138,0,0.22) 0%, rgba(46,155,255,0.16) 42%, transparent 74%)",
            }}
          />

          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="relative z-10 flex flex-col items-center"
          >
            <img
              src="/moviebox-icon.png"
              alt={`${fullName} logo`}
              className="mb-4 h-20 w-20 rounded-[20px] object-cover shadow-[0_0_35px_rgba(255,138,0,0.65)]"
            />
            <span
              className="text-3xl font-black tracking-tight sm:text-4xl"
              style={{
                background: "linear-gradient(135deg, #FFFFFF 0%, #FFC93C 55%, #2E9BFF 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              {fullName}
            </span>
            <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.28em] text-amber-300/90">
              {siteConfig.brandBy}
            </p>
          </motion.div>

          <div
            className="relative z-10 mt-8 h-[3px] w-44 overflow-hidden rounded-full"
            style={{ background: "rgba(255,255,255,0.12)" }}
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${progress}%`,
                background: "linear-gradient(90deg, #FF8A00, #FFC93C, #2E9BFF)",
                boxShadow: "0 0 10px rgba(255,138,0,0.7)",
              }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
