"use client";

import { motion } from "framer-motion";
import MovieCard from "./MovieCard";
import { Sparkles, Star, Film, Tv } from "lucide-react";

export default function RecommendationGrid({ inputMovie, recommendations }) {
  if (!recommendations || recommendations.length === 0) return null;

  const isTv = inputMovie?.content_type?.toLowerCase().includes("tv");

  return (
    <section className="py-16 px-4 max-w-7xl mx-auto w-full" id="recommendations">
      {/* Selected Movie Showcase Header */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="mb-12 p-6 sm:p-8 rounded-3xl glass border border-glass-border/80 bg-gradient-to-r from-void-lighter/60 via-void/80 to-void-lighter/40 relative overflow-hidden"
      >
        <div className="flex flex-col md:flex-row items-center md:items-start gap-6 relative z-10">
          {/* Input Movie Poster */}
          {inputMovie?.posterUrl ? (
            <div className="w-28 sm:w-36 aspect-[2/3] rounded-2xl overflow-hidden shadow-[0_0_25px_rgba(0,229,255,0.2)] border border-accent-cyan/30 flex-shrink-0">
              <img
                src={inputMovie.posterUrl}
                alt={inputMovie.title}
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="w-28 sm:w-36 aspect-[2/3] rounded-2xl bg-white/5 border border-white/10 flex flex-col items-center justify-center text-accent-cyan flex-shrink-0 shadow-inner">
              {isTv ? <Tv className="w-10 h-10 mb-2" /> : <Film className="w-10 h-10 mb-2" />}
              <span className="text-[10px] font-mono uppercase tracking-wider text-text-dim text-center px-2">
                Seed Vector
              </span>
            </div>
          )}

          {/* Details */}
          <div className="flex-1 text-center md:text-left">
            <div className="inline-flex items-center gap-2 text-accent-cyan font-mono text-xs uppercase tracking-widest px-3 py-1 rounded-full bg-accent-cyan/10 border border-accent-cyan/20 mb-3">
              <Sparkles className="w-3.5 h-3.5 animate-spin-slow" />
              <span>Reference Seed Anchor</span>
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight mb-3">
              Because you chose{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-accent-cyan via-accent-purple to-pink-500">
                {inputMovie?.title || "your selection"}
              </span>
            </h2>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 text-sm text-text-secondary mb-4">
              {inputMovie?.year && (
                <span className="px-2.5 py-0.5 rounded-md bg-white/5 font-mono text-xs">
                  {inputMovie.year}
                </span>
              )}
              {inputMovie?.rating != null && (
                <span className="px-2.5 py-0.5 rounded-md bg-rating-gold/10 text-rating-gold border border-rating-gold/20 font-semibold text-xs flex items-center gap-1">
                  <Star className="w-3 h-3 fill-current" />
                  {typeof inputMovie.rating === "number"
                    ? inputMovie.rating.toFixed(1)
                    : inputMovie.rating}
                </span>
              )}
              {inputMovie?.genres?.map((g) => (
                <span
                  key={g}
                  className="px-2.5 py-0.5 rounded-md bg-white/5 text-text-secondary text-xs uppercase tracking-wider"
                >
                  {g}
                </span>
              ))}
            </div>

            <p className="text-text-secondary text-sm sm:text-base max-w-3xl leading-relaxed">
              {inputMovie?.plot ||
                "Mapped through 768-dimensional latent space to locate nearest neighbor vectors."}
            </p>
          </div>
        </div>

        {/* Ambient background glow */}
        <div className="absolute -top-20 -right-20 w-80 h-80 bg-accent-cyan/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-20 w-80 h-80 bg-accent-purple/10 rounded-full blur-3xl pointer-events-none" />
      </motion.div>

      {/* Grid Header */}
      <div className="mb-6 flex items-center justify-between">
        <h3 className="text-xl sm:text-2xl font-bold text-text-primary flex items-center gap-2">
          <span>Top Semantic Matches</span>
          <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-accent-cyan/10 text-accent-cyan border border-accent-cyan/20">
            {recommendations.length} Results
          </span>
        </h3>
        <span className="text-xs font-mono text-text-dim hidden sm:inline-block">
          Exact Cosine Similarity (IndexFlatIP)
        </span>
      </div>

      {/* Movie Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {recommendations.map((movie, index) => (
          <MovieCard
            key={`${movie.tmdb_id || movie.title}-${index}`}
            movie={movie}
            index={index}
          />
        ))}
      </div>
    </section>
  );
}
