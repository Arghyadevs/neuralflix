import { NextResponse } from "next/server";

async function fetchTmdbPoster(tmdbId, contentType, apiKey) {
  if (!tmdbId || !apiKey) return null;
  try {
    const ct = (contentType || "").toLowerCase();
    const type = (ct === "tv series" || ct === "tv show" || ct === "tv") ? "tv" : "movie";
    const isBearer = apiKey.startsWith("ey") || apiKey.length > 50;

    const url = isBearer
      ? `https://api.themoviedb.org/3/${type}/${tmdbId}`
      : `https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${apiKey}`;

    const headers = isBearer ? { Authorization: `Bearer ${apiKey}` } : {};

    const res = await fetch(url, {
      headers,
      next: { revalidate: 86400 } // cache for 24h
    });

    if (!res.ok) {
      console.warn(`TMDB fetch failed for ${type}/${tmdbId} (Status ${res.status})`);
      return null;
    }

    const tmdbData = await res.json();
    if (tmdbData.poster_path) {
      return `https://image.tmdb.org/t/p/w500${tmdbData.poster_path}`;
    }
  } catch (e) {
    console.error(`Error fetching poster for TMDB ID ${tmdbId}:`, e.message);
  }
  return null;
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { title, top_k = 8, tmdbKey } = body;

    if (!title) {
      return NextResponse.json(
        { error: "Title is required" },
        { status: 400 }
      );
    }

    // Fetch recommendations from FastAPI server
    const backendUrl = process.env.BACKEND_URL || "http://127.0.0.1:8000";
    const aiResponse = await fetch(`${backendUrl}/recommend`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, top_k }),
    });

    if (!aiResponse.ok) {
      const err = await aiResponse.json().catch(() => ({}));
      return NextResponse.json(
        { error: err.detail || `FastAPI backend error: ${aiResponse.status}` },
        { status: aiResponse.status }
      );
    }

    const aiData = await aiResponse.json();
    const scored = aiData.recommendations || [];
    const inputMovie = aiData.input || {};

    // Determine TMDB API Key from request body, headers, or environment variables
    const headerKey = request.headers.get("x-tmdb-key");
    const envKey = process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY;
    const effectiveTmdbKey = (tmdbKey || headerKey || envKey || "").trim();

    const inputGenres = new Set(inputMovie.genres || []);
    const inputCast = new Set(inputMovie.cast || []);
    const inputDirectors = new Set(inputMovie.directors || []);

    // Fetch poster for the input movie
    const inputPosterUrl = await fetchTmdbPoster(
      inputMovie.tmdb_id,
      inputMovie.content_type,
      effectiveTmdbKey
    );

    // Fetch posters & match reasons for each recommendation
    const recommendations = await Promise.all(
      scored.map(async (rec) => {
        const reasons = [];
        const sharedGenres = (rec.genres || []).filter((g) => inputGenres.has(g));
        if (sharedGenres.length > 0) {
          reasons.push(`Genre match: ${sharedGenres.join(", ")}`);
        }

        const sharedCast = (rec.cast || []).filter((c) => inputCast.has(c));
        if (sharedCast.length > 0) {
          reasons.push(`Shared actor(s): ${sharedCast.join(", ")}`);
        }

        const sharedDirectors = (rec.directors || []).filter((d) =>
          inputDirectors.has(d)
        );
        if (sharedDirectors.length > 0) {
          reasons.push(`Same director: ${sharedDirectors.join(", ")}`);
        }

        if (reasons.length === 0) {
          reasons.push("Similar mood and storytelling (semantic similarity)");
        }

        const posterUrl = await fetchTmdbPoster(
          rec.tmdb_id,
          rec.content_type,
          effectiveTmdbKey
        );

        return {
          title: rec.title,
          year: rec.year,
          genres: rec.genres,
          rating: rec.rating,
          plot: rec.plot,
          cast: rec.cast,
          directors: rec.directors,
          keywords: rec.keywords,
          tmdb_id: rec.tmdb_id,
          content_type: rec.content_type,
          similarity: rec.similarity,
          posterUrl,
          reasons,
        };
      })
    );

    return NextResponse.json({
      input: {
        title: inputMovie.title,
        year: inputMovie.year,
        genres: inputMovie.genres,
        rating: inputMovie.rating,
        plot: inputMovie.plot,
        content_type: inputMovie.content_type,
        posterUrl: inputPosterUrl,
      },
      recommendations,
      meta: {
        engine: "FAISS (python)",
        vector_dim: 768,
        model: "all-mpnet-base-v2",
        tmdbKeyConfigured: Boolean(effectiveTmdbKey),
      },
    });
  } catch (error) {
    console.error("Error in recommend API:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
