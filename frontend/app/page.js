"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import HeroSection from "@/components/HeroSection";
import NeuralLoader from "@/components/NeuralLoader";
import RecommendationGrid from "@/components/RecommendationGrid";
import TerminalPanel from "@/components/TerminalPanel";
import TmdbKeyModal from "@/components/TmdbKeyModal";

import Logo from "@/components/Logo";

export default function Home() {
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [logs, setLogs] = useState([]);
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);
  const [hasLocalTmdbKey, setHasLocalTmdbKey] = useState(false);
  const [hasServerTmdbKey, setHasServerTmdbKey] = useState(false);
  const [searchError, setSearchError] = useState("");
  const resultsRef = useRef(null);
  const activeSearch = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/tmdb-status", { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => setHasServerTmdbKey(Boolean(data.configured)))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        setHasLocalTmdbKey(Boolean(localStorage.getItem("neuralflix_tmdb_key")));
      } catch {
        // Search can use the server key when storage is unavailable.
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const handleKeyUpdated = (newKey) => {
    setHasLocalTmdbKey(Boolean(newKey));
    addLog(newKey ? "Personal TMDB key saved." : "Personal TMDB key cleared.");
  };

  const addLog = useCallback((message, type = "info") => {
    setLogs((prev) => [...prev, { message, type, timestamp: Date.now() }]);
  }, []);

  useEffect(() => {
    if (isLoading || searchError || !results) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultsRef.current?.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth" });
  }, [isLoading, results, searchError]);

  const handleCompare = async (titles) => {
    if (!titles.length || activeSearch.current) return;

    activeSearch.current = true;
    setIsLoading(true);
    setSearchError("");
    const start = performance.now();
    addLog(`Comparing recommendations for ${titles.join(" + ")}…`, "prefix");

    try {
      let tmdbKey;
      if (hasLocalTmdbKey) {
        tmdbKey = localStorage.getItem("neuralflix_tmdb_key") || undefined;
      }
      const response = await fetch("/api/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titles, top_k: 8, tmdbKey }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        const message = data?.missing?.length
          ? `Titles outside the NeuralFlix catalog: ${data.missing.join(", ")}.`
          : data?.error || "Search is temporarily unavailable. Try again.";
        throw new Error(message);
      }

      setResults(data);
      addLog(
        `Received ${data.recommendations.length} FAISS matches in ${Math.round(performance.now() - start)} ms.`,
        "success"
      );
    } catch (err) {
      const message = err instanceof TypeError
        ? "Could not connect to NeuralFlix. Try again."
        : err.message;
      setSearchError(message);
      addLog(message, "error");
    } finally {
      activeSearch.current = false;
      setIsLoading(false);
    }
  };

  return (
    <main className="relative min-h-screen flex flex-col">
      {/* Background stays persistent */}
      <HeroSection
        onCompare={handleCompare}
        isLoading={isLoading}
        onOpenKeyModal={() => setIsKeyModalOpen(true)}
        hasTmdbKey={hasLocalTmdbKey || hasServerTmdbKey}
        searchError={searchError}
      />

      <AnimatePresence>
        {isLoading && (
          <motion.div
            key="loader"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="flex justify-center w-full bg-void-light/50 border-y border-glass-border"
          >
            <NeuralLoader />
          </motion.div>
        )}
      </AnimatePresence>

      {results && (
        <motion.div
          key={JSON.stringify(results.inputs)}
          ref={resultsRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex-1 bg-void"
        >
          <RecommendationGrid
            inputMovie={results.input}
            inputs={results.inputs}
            recommendations={results.recommendations}
            genreRecommendations={results.genreRecommendations}
          />
        </motion.div>
      )}

      <TerminalPanel logs={logs} />

      {/* TMDB Key Modal */}
      <TmdbKeyModal
        isOpen={isKeyModalOpen}
        onClose={() => setIsKeyModalOpen(false)}
        onKeyUpdated={handleKeyUpdated}
      />

      {/* Footer */}
      {results && !isLoading && (
        <footer className="py-10 text-center border-t border-glass-border flex flex-col items-center gap-3">
          <Logo size="sm" withText={true} />
          <p className="text-text-dim text-xs font-mono uppercase tracking-widest">
            Powered by FAISS & Sentence-Transformers • Metadata by TMDB
          </p>
        </footer>
      )}
    </main>
  );
}
