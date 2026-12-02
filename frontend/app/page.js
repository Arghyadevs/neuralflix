"use client";

import { useState, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import HeroSection from "@/components/HeroSection";
import NeuralLoader from "@/components/NeuralLoader";
import RecommendationGrid from "@/components/RecommendationGrid";
import TerminalPanel from "@/components/TerminalPanel";
import TmdbKeyModal from "@/components/TmdbKeyModal";

import Logo from "@/components/Logo";

export default function Home() {
  const [isLoading, setIsLoading] = useState(false);
  const [recommendations, setRecommendations] = useState(null);
  const [inputMovie, setInputMovie] = useState(null);
  const [logs, setLogs] = useState([]);
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);
  const [tmdbKey, setTmdbKey] = useState("");
  const [hasTmdbKey, setHasTmdbKey] = useState(false);

  // Sync TMDB key status on load
  useEffect(() => {
    const localKey = localStorage.getItem("neuralflix_tmdb_key") || "";
    setTmdbKey(localKey);

    // Also check server env
    fetch("/api/tmdb-status")
      .then((res) => res.json())
      .then((data) => {
        setHasTmdbKey(Boolean(localKey) || Boolean(data?.configured));
      })
      .catch(() => {
        setHasTmdbKey(Boolean(localKey));
      });
  }, []);

  const handleKeyUpdated = (newKey) => {
    setTmdbKey(newKey);
    setHasTmdbKey(Boolean(newKey));
    addLog(
      newKey
        ? "TMDB API Key active. High-res posters will be fetched."
        : "TMDB API Key cleared.",
      "info"
    );
  };

  const addLog = useCallback((message, type = "info") => {
    setLogs((prev) => [...prev, { message, type, timestamp: Date.now() }]);
  }, []);

  const handleSelectMovie = async (title) => {
    if (!title) return;

    setIsLoading(true);
    setRecommendations(null);

    // Terminal logging flow
    addLog(`Received query for: "${title}"`, "prefix");

    try {
      addLog(`Initializing FAISS search pipeline...`);

      const currentKey = tmdbKey || localStorage.getItem("neuralflix_tmdb_key") || "";

      const response = await fetch("/api/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          top_k: 8,
          tmdbKey: currentKey || undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to fetch recommendations");
      }

      // Check if posters were enriched
      const postersCount = (data.recommendations || []).filter((r) => r.posterUrl).length;

      // Simulate network delay for effect and terminal logs
      setTimeout(() => addLog(`Extracted feature vector from database.`), 700);
      setTimeout(
        () => addLog(`Querying FAISS index [model: ${data.meta.model}]...`),
        1400
      );
      setTimeout(() => {
        addLog(
          `Found ${data.recommendations.length} nearest neighbors. L2 distance computed.`,
          "success"
        );
        if (postersCount > 0) {
          addLog(`Enriched ${postersCount} titles with TMDB HD posters.`, "success");
        } else if (!data.meta?.tmdbKeyConfigured) {
          addLog(
            `Notice: Connect your TMDB API key to reveal live movie posters.`,
            "warn"
          );
        }
      }, 2100);

      setTimeout(() => {
        setInputMovie(data.input);
        setRecommendations(data.recommendations);
        setIsLoading(false);

        // Scroll to results smoothly
        setTimeout(() => {
          document.getElementById("recommendations")?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }, 150);
      }, 2800);
    } catch (err) {
      console.error(err);
      addLog(`ERR: ${err.message}`, "error");
      setIsLoading(false);
      alert(err.message);
    }
  };

  return (
    <main className="relative min-h-screen flex flex-col">
      {/* Background stays persistent */}
      <HeroSection
        onSelectMovie={handleSelectMovie}
        isLoading={isLoading}
        onOpenKeyModal={() => setIsKeyModalOpen(true)}
        hasTmdbKey={hasTmdbKey}
      />

      <AnimatePresence mode="wait">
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

        {recommendations && !isLoading && (
          <motion.div
            key="results"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex-1 bg-void"
          >
            <RecommendationGrid
              inputMovie={inputMovie}
              recommendations={recommendations}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <TerminalPanel logs={logs} />

      {/* TMDB Key Modal */}
      <TmdbKeyModal
        isOpen={isKeyModalOpen}
        onClose={() => setIsKeyModalOpen(false)}
        onKeyUpdated={handleKeyUpdated}
      />

      {/* Footer */}
      {recommendations && !isLoading && (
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
