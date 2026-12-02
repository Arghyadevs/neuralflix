import { NextResponse } from "next/server";

export async function GET(request) {
  const envKey = (process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY || "").trim();
  return NextResponse.json({
    configured: Boolean(envKey),
    source: envKey ? "env" : "none",
    hint: envKey ? `${envKey.slice(0, 4)}...${envKey.slice(-4)}` : null,
  });
}

export async function POST(request) {
  try {
    const { key } = await request.json();
    const testKey = (key || process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY || "").trim();

    if (!testKey) {
      return NextResponse.json(
        { valid: false, error: "No API key provided" },
        { status: 400 }
      );
    }

    const isBearer = testKey.startsWith("ey") || testKey.length > 50;
    const url = isBearer
      ? "https://api.themoviedb.org/3/authentication"
      : `https://api.themoviedb.org/3/authentication?api_key=${testKey}`;
    const headers = isBearer ? { Authorization: `Bearer ${testKey}` } : {};

    const res = await fetch(url, { headers });
    const data = await res.json().catch(() => ({}));

    if (res.ok && data.success !== false) {
      return NextResponse.json({
        valid: true,
        message: "TMDB API Key is valid and active!",
      });
    }

    return NextResponse.json(
      {
        valid: false,
        error: data.status_message || `TMDB responded with HTTP ${res.status}`,
      },
      { status: 400 }
    );
  } catch (error) {
    return NextResponse.json(
      { valid: false, error: error.message || "Failed to contact TMDB" },
      { status: 500 }
    );
  }
}
