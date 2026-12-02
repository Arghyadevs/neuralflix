"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Star, Navigation, Film, Tv, Sparkles, ImageOff } from "lucide-react";

export default function MovieCard({ movie, index }) {
  const {
    title,
    year,
    genres = [],
    rating,
    plot,
    similarity,
    reasons = [],
    posterUrl,
    content_type,
  } = movie;

  const [imageError, setImageError] = useState(false);
  const isTv = content_type?.toLowerCase().includes("tv");
  const hasValidPoster = Boolean(posterUrl) && !imageError;

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.08 }}
      className="group relative h-[450px] rounded-2xl overflow-hidden glass border border-glass-border/70 hover:border-accent-cyan/50 hover:shadow-[0_0_30px_rgba(0,229,255,0.25)] transition-all duration-500 transform hover:-translate-y-2 flex flex-col justify-end"
    >
      {/* Poster Background */}
      <div className="absolute inset-0 z-0 bg-[#0d0e15] overflow-hidden">
        {hasValidPoster ? (
          <>
            {/* Real TMDB Movie Poster */}
            <img
              src={posterUrl}
              alt={title}
              loading="lazy"
              onError={() => setImageError(true)}
              className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-108"
            />
            {/* Top subtle vignette for badge contrast */}
            <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/80 via-black/30 to-transparent pointer-events-none" />
            {/* Bottom gradient to ensure text readability */}
            <div className="absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-[#0a0a10] via-[#0a0a10]/85 via-45% to-transparent pointer-events-none" />
          </>
        ) : (
          /* Sleek Fallback when no poster is available */
          <div className="relative w-full h-full flex flex-col items-center justify-center p-6 bg-gradient-to-b from-[#141523] via-[#0c0d16] to-[#07070b] text-center">
            <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mb-4 text-accent-cyan group-hover:scale-110 transition-transform shadow-[0_0_20px_rgba(0,229,255,0.15)]">
              {isTv ? <Tv className="w-8 h-8" /> : <Film className="w-8 h-8" />}
            </div>
            <span className="text-xs font-mono text-text-dim uppercase tracking-wider mb-1">
              {year || "Feature"} • {isTv ? "TV Series" : "Movie"}
            </span>
            <h4 className="text-lg font-bold text-text-primary line-clamp-2 px-2">
              {title}
            </h4>
            <div className="mt-4 px-2.5 py-1 rounded-full bg-accent-cyan/10 border border-accent-cyan/20 text-[11px] font-mono text-accent-cyan flex items-center gap-1.5">
              <Sparkles className="w-3 h-3" />
              <span>Add TMDB Key for Poster</span>
            </div>
            {/* Bottom gradient */}
            <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#0a0a10] to-transparent pointer-events-none" />
          </div>
        )}
      </div>

      {/* Badges Bar (Top) */}
      <div className="absolute top-3.5 inset-x-3.5 z-20 flex items-center justify-between pointer-events-none">
        {/* Left: Content Type & Rating */}
        <div className="flex items-center gap-1.5">
          <span className="glass px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-wider uppercase text-text-secondary border border-white/10 shadow-sm flex items-center gap-1">
            {isTv ? <Tv className="w-2.5 h-2.5 text-accent-purple" /> : <Film className="w-2.5 h-2.5 text-accent-cyan" />}
            {isTv ? "TV" : "Movie"}
          </span>

          {rating != null && (
            <span className="glass px-2 py-0.5 rounded-md text-[11px] font-semibold text-rating-gold border border-rating-gold/30 flex items-center gap-1 shadow-sm">
              <Star className="w-3 h-3 fill-current" />
              {typeof rating === "number" ? rating.toFixed(1) : rating}
            </span>
          )}
        </div>

        {/* Right: Similarity Score Badge */}
        {similarity != null && (
          <div className="glass px-2.5 py-0.5 rounded-full border border-accent-cyan/40 flex items-center gap-1 shadow-[0_0_12px_rgba(0,229,255,0.3)] bg-void/70 backdrop-blur-md">
            <Navigation className="w-3 h-3 text-accent-cyan animate-pulse" />
            <span className="font-mono text-xs font-bold text-text-primary">
              {(similarity * 100).toFixed(1)}%
            </span>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <div className="relative z-10 p-5 flex flex-col justify-end w-full">
        {/* Default View (Title, Year, Genres) */}
        <div className="transition-transform duration-300 ease-out group-hover:-translate-y-2">
          <div className="text-xs text-text-secondary font-mono mb-1 flex items-center gap-2">
            <span>{year}</span>
            {genres.length > 0 && <span className="text-text-dim">•</span>}
            <span className="truncate max-w-[170px] text-text-dim">
              {genres.slice(0, 2).join(", ")}
            </span>
          </div>

          <h3 className="text-xl font-bold text-text-primary leading-tight mb-2.5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)] group-hover:text-accent-cyan transition-colors line-clamp-2">
            {title}
          </h3>

          <div className="flex flex-wrap gap-1.5 mb-1">
            {genres.slice(0, 3).map((g) => (
              <span
                key={g}
                className="px-2 py-0.5 rounded-md uppercase tracking-wider text-[9px] font-semibold bg-white/10 text-text-secondary border border-white/5 backdrop-blur-sm"
              >
                {g}
              </span>
            ))}
          </div>
        </div>

        {/* Hover Panel: Plot Synopsis & Vector Match Reasons */}
        <div className="max-h-0 opacity-0 group-hover:max-h-56 group-hover:opacity-100 transition-all duration-300 ease-out overflow-hidden mt-0 group-hover:mt-2 pt-0 group-hover:pt-3 border-t border-transparent group-hover:border-white/10 bg-void/85 -mx-5 -mb-5 p-5 backdrop-blur-md">
          <p className="text-xs text-text-secondary leading-relaxed line-clamp-3 mb-2.5 font-sans">
            {plot || "No synopsis available for this title."}
          </p>

          {reasons && reasons.length > 0 && (
            <div className="pt-2 border-t border-white/10">
              <div className="flex items-center gap-1 text-[10px] uppercase font-mono tracking-wider text-accent-cyan mb-1 font-semibold">
                <Sparkles className="w-2.5 h-2.5" />
                <span>Vector Insight</span>
              </div>
              <p className="text-xs text-accent-purple font-medium line-clamp-2">
                {reasons[0]}
              </p>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
