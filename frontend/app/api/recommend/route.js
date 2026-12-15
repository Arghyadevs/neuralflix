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
      signal: AbortSignal.timeout(3500),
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
    const body = await request.json().catch(() => null);
    const { title, titles, top_k = 8, tmdbKey } = body ?? {};
    const supplied = titles === undefined ? [title] : titles;
    if (
      (title !== undefined && titles !== undefined) ||
      !Array.isArray(supplied) ||
      supplied.length < 1 || supplied.length > 5 ||
      supplied.some((item) => typeof item !== "string" || !item.trim())
    ) {
      return NextResponse.json(
        { error: "Provide one to five movie or TV titles" },
        { status: 400 }
      );
    }

    if (!Number.isInteger(top_k) || top_k < 1 || top_k > 50) {
      return NextResponse.json(
        { error: "top_k must be an integer between 1 and 50" },
        { status: 400 }
      );
    }

    const backendUrl = (process.env.BACKEND_URL?.trim() ||
      (process.env.VERCEL ? "" : "http://127.0.0.1:8000")).replace(/\/+$/, "");
    if (!backendUrl) {
      console.error("BACKEND_URL is missing in the hosted environment");
      return NextResponse.json(
        { error: "Recommendation service is unavailable" },
        { status: 503 }
      );
    }
    const aiResponse = await fetch(`${backendUrl}/recommend`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(titles === undefined
        ? { title: title.trim(), top_k }
        : { titles: supplied.map((item) => item.trim()), top_k }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!aiResponse.ok) {
      if (aiResponse.status === 404) {
        const data = await aiResponse.json().catch(() => null);
        const missing = data?.detail?.titles;
        return NextResponse.json(
          { error: "Movie or TV series not found", ...(Array.isArray(missing) && { missing }) },
          { status: 404 }
        );
      }

      throw new Error(`Recommendation backend returned HTTP ${aiResponse.status}`);
    }

    const aiData = await aiResponse.json();
    const scored = aiData.recommendations || [];
    const inputMovie = aiData.input || {};

    // Determine TMDB API Key from request body, headers, or environment variables
    const headerKey = request.headers.get("x-tmdb-key");
    const envKey = process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY;
    const effectiveTmdbKey = [tmdbKey, headerKey, envKey]
      .find((key) => typeof key === "string" && key.trim())?.trim() || "";

    // Fetch poster for the input movie
    const inputPosterPromise = fetchTmdbPoster(
      inputMovie.tmdb_id,
      inputMovie.content_type,
      effectiveTmdbKey
    );

    // Fetch posters & match reasons for each recommendation
    const recommendations = await Promise.all(
      scored.map(async (rec) => {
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
          reasons: rec.reasons ?? [],
        };
      })
    );

    const inputPosterUrl = await inputPosterPromise;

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
      inputs: (aiData.inputs ?? [inputMovie]).map((item) => ({
        title: item.title,
        year: item.year,
        content_type: item.content_type,
      })),
      recommendations,
      genreRecommendations: aiData.genre_recommendations ?? [],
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
      { error: "Recommendation service is temporarily unavailable. Try again shortly." },
      { status: 502 }
    );
  }
}
