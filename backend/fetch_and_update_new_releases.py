#!/usr/bin/env python3
"""
Fetch brand-new releases (movies and TV series) from TMDB,
append them to media_database.json, compute embeddings,
and rebuild the FAISS vector index.
"""

import os
import sys
import json
import time
import shutil
import requests
import numpy as np
import faiss
from concurrent.futures import ThreadPoolExecutor, as_completed
from sentence_transformers import SentenceTransformer

TMDB_API_KEY = os.getenv("TMDB_API_KEY")
if not TMDB_API_KEY:
    # Try reading from .env in backend or frontend/.env.local
    for env_path in [".env", "backend/.env", "../frontend/.env.local", "frontend/.env.local"]:
        if os.path.exists(env_path):
            with open(env_path) as f:
                for line in f:
                    if line.startswith("TMDB_API_KEY=") or line.startswith("NEXT_PUBLIC_TMDB_API_KEY="):
                        val = line.split("=", 1)[1].strip()
                        if val:
                            TMDB_API_KEY = val
                            break
        if TMDB_API_KEY:
            break

if not TMDB_API_KEY:
    print("Error: No TMDB_API_KEY found.")
    sys.exit(1)

BASE_URL = "https://api.themoviedb.org/3"
HEADERS = {}
if TMDB_API_KEY.startswith("ey") or len(TMDB_API_KEY) > 50:
    HEADERS["Authorization"] = f"Bearer {TMDB_API_KEY}"
    PARAMS_BASE = {"language": "en-US"}
else:
    PARAMS_BASE = {"api_key": TMDB_API_KEY, "language": "en-US"}

def tmdb_get(endpoint: str, params: dict = None, timeout: int = 10):
    p = {**PARAMS_BASE, **(params or {})}
    url = f"{BASE_URL}/{endpoint}"
    for attempt in range(3):
        try:
            resp = requests.get(url, params=p, headers=HEADERS, timeout=timeout)
            if resp.status_code == 200:
                return resp.json()
            elif resp.status_code == 429:
                time.sleep(1 + attempt)
                continue
            else:
                return None
        except Exception:
            time.sleep(0.5)
    return None

def fetch_movie_details(movie_id: int) -> dict | None:
    detail = tmdb_get(f"movie/{movie_id}")
    if not detail or not detail.get("title"):
        return None

    plot = detail.get("overview", "")
    genres = [g["name"] for g in detail.get("genres", [])]
    if not plot and not genres:
        return None

    credits = tmdb_get(f"movie/{movie_id}/credits") or {}
    kw_data = tmdb_get(f"movie/{movie_id}/keywords") or {}

    cast = [c["name"] for c in credits.get("cast", [])[:8]]
    directors = [c["name"] for c in credits.get("crew", []) if c.get("job") == "Director"]
    keywords = [k["name"] for k in kw_data.get("keywords", [])[:10]]

    return {
        "tmdb_id": movie_id,
        "content_type": "Movie",
        "title": detail.get("title"),
        "year": str(detail.get("release_date", ""))[:4],
        "genres": genres,
        "cast": cast,
        "directors": directors,
        "creators": [],
        "plot": plot,
        "keywords": keywords,
        "rating": round(float(detail.get("vote_average", 0)), 3) if detail.get("vote_average") is not None else None,
        "seasons": None,
    }

def fetch_tv_details(tv_id: int) -> dict | None:
    detail = tmdb_get(f"tv/{tv_id}")
    if not detail or not detail.get("name"):
        return None

    plot = detail.get("overview", "")
    genres = [g["name"] for g in detail.get("genres", [])]
    if not plot and not genres:
        return None

    credits = tmdb_get(f"tv/{tv_id}/credits") or {}
    kw_data = tmdb_get(f"tv/{tv_id}/keywords") or {}

    cast = [c["name"] for c in credits.get("cast", [])[:8]]
    creators = [c["name"] for c in detail.get("created_by", [])]
    keywords = [k["name"] for k in kw_data.get("results", [])[:10]]

    return {
        "tmdb_id": tv_id,
        "content_type": "TV Series",
        "title": detail.get("name"),
        "year": str(detail.get("first_air_date", ""))[:4],
        "genres": genres,
        "cast": cast,
        "directors": [],
        "creators": creators,
        "plot": plot,
        "keywords": keywords,
        "rating": round(float(detail.get("vote_average", 0)), 3) if detail.get("vote_average") is not None else None,
        "seasons": detail.get("number_of_seasons"),
    }

def content_to_text(item: dict) -> str:
    parts = [
        " ".join(item.get("genres", [])),
        " ".join(item.get("genres", [])),  # doubled for emphasis
        " ".join(item.get("directors", [])),
        " ".join(item.get("creators", [])),
        " ".join(item.get("cast", [])[:5]),
        item.get("plot", ""),
        " ".join(item.get("keywords", [])),
    ]
    return " ".join(p for p in parts if p).strip()

def main():
    print("=== NeuralFlix Brand-New Releases Update Pipeline ===")

    # 1. Load current database
    db_file = "media_database.json"
    if not os.path.exists(db_file) and os.path.exists("backend/media_database.json"):
        db_file = "backend/media_database.json"

    media_db = {}
    if os.path.exists(db_file):
        with open(db_file, "r") as f:
            media_db = json.load(f)
        print(f"Loaded existing database: {len(media_db)} titles.")
    else:
        print("Starting new database.")

    existing_tmdb_ids = {v["tmdb_id"] for v in media_db.values() if "tmdb_id" in v}
    print(f"Indexed existing TMDB IDs: {len(existing_tmdb_ids)}")

    # 2. Discover brand new releases
    print("\n[Step 1/4] Discovering brand-new releases from TMDB...")
    candidate_movies = set()
    candidate_tv = set()

    movie_sources = [
        ("movie/now_playing", 5),
        ("movie/upcoming", 5),
        ("trending/movie/day", 5),
        ("trending/movie/week", 5),
        ("discover/movie", 5, {"primary_release_year": "2026", "sort_by": "popularity.desc"}),
        ("discover/movie", 5, {"primary_release_year": "2025", "sort_by": "popularity.desc"}),
        ("discover/movie", 5, {"primary_release_year": "2024", "sort_by": "popularity.desc"}),
    ]

    for item in movie_sources:
        endpoint = item[0]
        pages = item[1]
        extra_params = item[2] if len(item) > 2 else {}
        for p in range(1, pages + 1):
            data = tmdb_get(endpoint, {**extra_params, "page": p})
            if data and "results" in data:
                for m in data["results"]:
                    mid = m.get("id")
                    if mid and mid not in existing_tmdb_ids:
                        candidate_movies.add(mid)

    tv_sources = [
        ("tv/on_the_air", 5),
        ("tv/airing_today", 3),
        ("trending/tv/day", 5),
        ("trending/tv/week", 5),
        ("discover/tv", 5, {"first_air_date_year": "2026", "sort_by": "popularity.desc"}),
        ("discover/tv", 5, {"first_air_date_year": "2025", "sort_by": "popularity.desc"}),
        ("discover/tv", 5, {"first_air_date_year": "2024", "sort_by": "popularity.desc"}),
    ]

    for item in tv_sources:
        endpoint = item[0]
        pages = item[1]
        extra_params = item[2] if len(item) > 2 else {}
        for p in range(1, pages + 1):
            data = tmdb_get(endpoint, {**extra_params, "page": p})
            if data and "results" in data:
                for t in data["results"]:
                    tid = t.get("id")
                    if tid and tid not in existing_tmdb_ids:
                        candidate_tv.add(tid)

    print(f"Found {len(candidate_movies)} new candidate movie IDs.")
    print(f"Found {len(candidate_tv)} new candidate TV IDs.")

    # 3. Fetch detailed metadata concurrently
    print("\n[Step 2/4] Fetching metadata for new releases...")
    new_added = 0

    with ThreadPoolExecutor(max_workers=8) as executor:
        future_to_movie = {executor.submit(fetch_movie_details, mid): mid for mid in candidate_movies}
        for future in as_completed(future_to_movie):
            res = future.result()
            if res and res.get("title"):
                key = f"movie:{res['title']}:{res['tmdb_id']}"
                media_db[key] = res
                existing_tmdb_ids.add(res["tmdb_id"])
                new_added += 1

    with ThreadPoolExecutor(max_workers=8) as executor:
        future_to_tv = {executor.submit(fetch_tv_details, tid): tid for tid in candidate_tv}
        for future in as_completed(future_to_tv):
            res = future.result()
            if res and res.get("title"):
                key = f"tv:{res['title']}:{res['tmdb_id']}"
                media_db[key] = res
                existing_tmdb_ids.add(res["tmdb_id"])
                new_added += 1

    print(f"Added {new_added} brand new releases to database!")
    print(f"Total database count: {len(media_db)} entries.")

    # Save updated JSON database
    target_db_path = "media_database.json" if os.path.exists("media.faiss") else "backend/media_database.json"
    with open(target_db_path, "w") as f:
        json.dump(media_db, f, indent=2)
    print(f"Saved: {target_db_path}")

    # 4. Compute embeddings and build FAISS index
    print("\n[Step 3/4] Encoding entries into 768-dim vectors using all-mpnet-base-v2...")
    db_items = list(media_db.values())
    texts = [content_to_text(m) for m in db_items]
    titles = [m["title"] for m in db_items]

    # Use CPU or MPS for PyTorch
    import torch
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    print(f"Using device: {device}")
    model = SentenceTransformer("all-mpnet-base-v2", device=device)

    embeddings = model.encode(
        texts,
        batch_size=64,
        show_progress_bar=True,
        normalize_embeddings=True,
        convert_to_numpy=True
    )

    print(f"Embeddings generated with shape: {embeddings.shape}")
    dim = embeddings.shape[1]
    index = faiss.IndexFlatIP(dim)
    index.add(embeddings.astype("float32"))

    # Write files
    base_dir = os.path.dirname(target_db_path) or "."
    faiss_path = os.path.join(base_dir, "media.faiss")
    npy_path = os.path.join(base_dir, "embeddings.npy")
    titles_path = os.path.join(base_dir, "media_titles.json")

    faiss.write_index(index, faiss_path)
    np.save(npy_path, embeddings)
    with open(titles_path, "w") as f:
        json.dump(titles, f)

    print(f"Saved FAISS index ({index.ntotal} vectors) to {faiss_path}")
    print(f"Saved embeddings to {npy_path}")
    print(f"Saved titles list to {titles_path}")

    # 5. Sync to frontend public
    print("\n[Step 4/4] Syncing titles to frontend...")
    frontend_public = "frontend/public" if os.path.exists("frontend/public") else "../frontend/public"
    if os.path.exists(frontend_public):
        shutil.copy(titles_path, os.path.join(frontend_public, "media_titles.json"))
        print(f"Synced {titles_path} -> {frontend_public}/media_titles.json")

    print("\n Update complete! All brand-new releases are now indexed.")

if __name__ == "__main__":
    main()
