"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Key, X, CheckCircle, AlertCircle, Loader2, ExternalLink, ShieldCheck } from "lucide-react";

export default function TmdbKeyModal({ isOpen, onClose, onKeyUpdated }) {
  const [apiKey, setApiKey] = useState("");
  const [status, setStatus] = useState("idle"); // idle | testing | success | error
  const [message, setMessage] = useState("");
  const [envStatus, setEnvStatus] = useState(null);

  // Check current key from localStorage and server
  useEffect(() => {
    if (isOpen) {
      const saved = localStorage.getItem("neuralflix_tmdb_key") || "";
      setApiKey(saved);
      setStatus("idle");
      setMessage("");

      // Query server status
      fetch("/api/tmdb-status")
        .then((res) => res.json())
        .then((data) => setEnvStatus(data))
        .catch(() => {});
    }
  }, [isOpen]);

  const handleTestAndSave = async (e) => {
    e?.preventDefault();
    const keyToTest = apiKey.trim();

    if (!keyToTest) {
      // User is clearing the local key
      localStorage.removeItem("neuralflix_tmdb_key");
      setStatus("idle");
      setMessage("Local key cleared. Using server environment key if available.");
      onKeyUpdated?.("");
      setTimeout(onClose, 1000);
      return;
    }

    setStatus("testing");
    setMessage("Verifying key with TMDB API...");

    try {
      const res = await fetch("/api/tmdb-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: keyToTest }),
      });

      const data = await res.json();

      if (res.ok && data.valid) {
        setStatus("success");
        setMessage("TMDB API Key verified & saved! Movie posters will now load.");
        localStorage.setItem("neuralflix_tmdb_key", keyToTest);
        onKeyUpdated?.(keyToTest);
        setTimeout(onClose, 1400);
      } else {
        setStatus("error");
        setMessage(data.error || "Invalid TMDB API key. Please check and try again.");
      }
    } catch (err) {
      setStatus("error");
      setMessage(err.message || "Failed to reach TMDB API.");
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="relative w-full max-w-lg p-6 sm:p-8 rounded-3xl glass border border-glass-border bg-void-lighter/95 shadow-[0_0_50px_rgba(0,229,255,0.15)] text-text-primary"
        >
          {/* Close Button */}
          <button
            onClick={onClose}
            className="absolute top-5 right-5 p-2 rounded-full hover:bg-white/10 text-text-secondary hover:text-text-primary transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Header */}
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-2xl bg-accent-cyan/10 border border-accent-cyan/30 flex items-center justify-center text-accent-cyan shadow-[0_0_15px_rgba(0,229,255,0.2)]">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xl font-bold">TMDB API Key</h3>
              <p className="text-xs text-text-secondary font-mono">
                Enables high-resolution movie posters in recommendations
              </p>
            </div>
          </div>

          {/* Environment Status Badge */}
          {envStatus?.configured && (
            <div className="mb-4 px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 flex-shrink-0" />
              <span>
                Server .env.local active (<b>{envStatus.hint}</b>). You can override it below.
              </span>
            </div>
          )}

          {/* Input Form */}
          <form onSubmit={handleTestAndSave} className="space-y-4">
            <div>
              <label className="block text-xs font-mono text-text-dim uppercase tracking-wider mb-2">
                TMDB API Key or Read Access Token (v3 / v4)
              </label>
              <input
                type="text"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="e.g. 8f2b4c10... or eyJhbGciOi..."
                className="w-full px-4 py-3 rounded-xl bg-white/5 border border-glass-border text-sm font-mono focus:outline-none focus:border-accent-cyan focus:ring-1 focus:ring-accent-cyan transition-all text-text-primary placeholder:text-text-dim/50"
              />
            </div>

            {/* Status Message */}
            {status !== "idle" && (
              <div
                className={`p-3 rounded-xl text-xs flex items-start gap-2 ${
                  status === "testing"
                    ? "bg-accent-cyan/10 text-accent-cyan border border-accent-cyan/20"
                    : status === "success"
                    ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                    : "bg-red-500/10 text-red-400 border border-red-500/20"
                }`}
              >
                {status === "testing" && <Loader2 className="w-4 h-4 animate-spin flex-shrink-0 mt-0.5" />}
                {status === "success" && <CheckCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />}
                {status === "error" && <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />}
                <span>{message}</span>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-between pt-2">
              <a
                href="https://www.themoviedb.org/settings/api"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-text-dim hover:text-accent-cyan transition-colors"
              >
                <span>Get a free TMDB key</span>
                <ExternalLink className="w-3 h-3" />
              </a>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-text-secondary hover:bg-white/5 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={status === "testing"}
                  className="px-5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-gradient-to-r from-accent-cyan to-accent-purple text-black hover:opacity-90 transition-opacity shadow-[0_0_20px_rgba(0,229,255,0.3)] disabled:opacity-50 flex items-center gap-1.5"
                >
                  {status === "testing" ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Validating...</span>
                    </>
                  ) : (
                    <span>Save & Connect</span>
                  )}
                </button>
              </div>
            </div>
          </form>

          {/* Env File Note */}
          <div className="mt-5 pt-4 border-t border-white/5 text-[11px] text-text-dim leading-relaxed">
            <span className="font-semibold text-text-secondary">Tip:</span> You can also add it to{" "}
            <code className="text-accent-cyan font-mono">frontend/.env.local</code> as{" "}
            <code className="text-accent-purple font-mono">TMDB_API_KEY=your_key_here</code>.
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
