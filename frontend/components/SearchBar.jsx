"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, X, Loader2 } from "lucide-react";

export default function SearchBar({ onCompare, isLoading, searchError }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState([]);
  const [selectionError, setSelectionError] = useState("");
  const titleLimit = 5;
  const [allTitles, setAllTitles] = useState([]);
  const [isFocused, setIsFocused] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const inputRef = useRef(null);

  // Fetch all titles on mount
  useEffect(() => {
    fetch("/api/titles")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setAllTitles(data);
      })
      .catch(console.error);
  }, []);

  const suggestions = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return [];

    const selectedKeys = new Set(selected.map((title) => title.toLowerCase()));
    const matches = [...new Set(allTitles)].filter((title) => {
      const key = title.toLowerCase();
      return key.includes(search) && !selectedKeys.has(key);
    });
    const matchRank = (title) => {
      const normalized = title.toLowerCase();
      if (normalized === search) return 0;
      return normalized.startsWith(search) ? 1 : 2;
    };
    return matches.sort((a, b) => matchRank(a) - matchRank(b) || a.localeCompare(b)).slice(0, 8);
  }, [allTitles, query, selected]);

  const handleSelect = (title) => {
    if (selected.length >= titleLimit) return;

    const catalogTitle = allTitles.find((item) => item.toLowerCase() === title.toLowerCase());
    if (!catalogTitle) {
      setSelectionError("Choose a title from the suggestions.");
      return;
    }
    if (selected.some((item) => item.toLowerCase() === catalogTitle.toLowerCase())) {
      setSelectionError("That title is already selected.");
      return;
    }
    setSelected((current) => [...current, catalogTitle]);
    setQuery("");
    setSelectionError("");
    setHighlightedIndex(-1);
    if (selected.length + 1 < titleLimit) inputRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (e.key === "ArrowDown" && showDropdown) {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev < suggestions.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === "ArrowUp" && showDropdown) {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev > 0 ? prev - 1 : suggestions.length - 1
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (showDropdown && suggestions[highlightedIndex]) {
        handleSelect(suggestions[highlightedIndex]);
      } else if (query.trim()) {
        handleSelect(query.trim());
      } else if (selected.length) {
        onCompare(selected);
      }
    } else if (e.key === "Escape") {
      setHighlightedIndex(-1);
      setIsFocused(false);
      inputRef.current?.blur();
    }
  };

  const clearQuery = () => {
    setQuery("");
    setSelectionError("");
    setHighlightedIndex(-1);
    inputRef.current?.focus();
  };

  const showDropdown = !isLoading && selected.length < titleLimit && isFocused && suggestions.length > 0;
  const error = selectionError || searchError;

  return (
    <div className="relative w-full max-w-2xl mx-auto" id="search-bar">
      {/* Glow ring */}
      <motion.div
        className="absolute -inset-1 rounded-2xl opacity-0 pointer-events-none"
        animate={{
          opacity: isFocused ? 1 : 0,
        }}
        transition={{ duration: 0.3 }}
        style={{
          background:
            "linear-gradient(135deg, rgba(0,229,255,0.2), rgba(187,134,252,0.2))",
          filter: "blur(12px)",
        }}
      />

      {/* Input container */}
      <div
        className={`relative flex items-center gap-3 px-5 py-4 rounded-xl transition-all duration-300 ${
          isFocused
            ? "glass border-accent-cyan/30 glow-cyan"
            : "glass border-glass-border"
        }`}
      >
        {isLoading ? (
          <Loader2 className="w-5 h-5 text-accent-cyan animate-spin flex-shrink-0" />
        ) : (
          <Search className="w-5 h-5 text-text-dim flex-shrink-0" />
        )}

        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectionError("");
            setHighlightedIndex(-1);
            setIsFocused(true);
          }}
          onFocus={() => setIsFocused(true)}
          onBlur={() => {
            // Delay to allow click on suggestion
            setTimeout(() => setIsFocused(false), 200);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search movies or TV shows"
          aria-label="Search movies or TV shows"
          aria-describedby={error ? "search-error search-instructions" : "search-instructions"}
          disabled={isLoading || selected.length === titleLimit}
          className="min-w-0 flex-1 bg-transparent outline-none text-text-primary placeholder:text-text-dim text-base sm:text-lg"
          id="search-input"
          autoComplete="off"
        />

        {query && (
          <button
            onClick={clearQuery}
            disabled={isLoading}
            className="p-1 rounded-lg hover:bg-glass-bg-hover transition-colors"
            aria-label="Clear search"
          >
            <X className="w-4 h-4 text-text-dim" />
          </button>
        )}
      </div>

      {/* Autocomplete dropdown */}
      <AnimatePresence>
        {showDropdown && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="absolute z-50 w-full mt-2 rounded-xl overflow-hidden"
            style={{
              background: "rgba(15, 15, 25, 0.92)",
              backdropFilter: "blur(24px)",
              WebkitBackdropFilter: "blur(24px)",
              border: "1px solid rgba(255,255,255,0.08)",
              boxShadow:
                "0 20px 60px rgba(0,0,0,0.5), 0 0 30px rgba(0,229,255,0.05)",
            }}
            id="search-dropdown"
          >
            <div className="p-2">
              <div className="px-3 py-1.5 text-[10px] text-text-dim uppercase tracking-widest font-mono">
                Suggestions • {suggestions.length} results
              </div>
              {suggestions.map((title, idx) => (
                <button
                  key={title}
                  onClick={() => handleSelect(title)}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  className={`w-full text-left px-4 py-3 rounded-lg flex items-center gap-3 transition-all duration-150 ${
                    idx === highlightedIndex
                      ? "bg-accent-cyan/10 text-accent-cyan"
                      : "text-text-primary hover:bg-glass-bg-hover"
                  }`}
                >
                  <Search
                    className={`w-3.5 h-3.5 flex-shrink-0 ${
                      idx === highlightedIndex
                        ? "text-accent-cyan"
                        : "text-text-dim"
                    }`}
                  />
                  <span className="truncate text-sm">{title}</span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="mt-4 text-left">
        <p id="search-instructions" className="text-sm text-text-secondary">
          Add up to five titles to compare semantic and genre-only recommendations.
        </p>
        {selected.length > 0 && (
          <ul aria-label="Selected titles" className="mt-3 flex flex-wrap gap-2">
            {selected.map((title) => (
              <li key={title} className="inline-flex max-w-full rounded-full border border-accent-cyan/30 bg-accent-cyan/10">
                <button
                  type="button"
                  disabled={isLoading}
                  aria-label={`Remove ${title}`}
                  onClick={() => {
                    setSelected((current) => current.filter((item) => item !== title));
                    setSelectionError("");
                  }}
                  className="flex items-center gap-2 rounded-full px-3 py-1.5 text-sm text-text-primary hover:bg-accent-cyan/15"
                >
                  <span className="truncate">{title}</span>
                  <X className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={() => {
            setSelectionError("");
            onCompare(selected);
          }}
          disabled={isLoading || selected.length === 0}
          className="mt-4 rounded-xl bg-accent-cyan px-4 py-2.5 text-sm font-semibold text-void hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? "Comparing…" : "Compare recommendations"}
        </button>
        {error && (
          <p id="search-error" role="alert" className="mt-3 text-sm text-red-300">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
