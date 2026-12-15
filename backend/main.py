import json
from pathlib import Path
from typing import Annotated

import faiss
import numpy as np
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, model_validator
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

print("Loading FAISS index and precomputed embeddings...")
data_dir = Path(__file__).resolve().parent
index = faiss.read_index(str(data_dir / "media.faiss"))
embeddings = np.load(data_dir / "embeddings.npy")

with (data_dir / "media_database.json").open(encoding="utf-8") as f:
    media_db = json.load(f)

db_items = list(media_db.values())
if embeddings.shape != (len(db_items), index.d) or index.ntotal != len(db_items):
    raise RuntimeError("NeuralFlix metadata, embeddings and FAISS index do not match")
print(f"Ready — {len(db_items)} entries indexed.")

# ─────────────────────────────────────────────────────────────────────────────
# Helper functions
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/")
def root():
    return {"status": "ok", "service": "NeuralFlix API"}


def explain_match(input_items: list, recommended: dict) -> list:
    rec_genres   = set(recommended.get('genres', []))
    rec_creators = set(recommended.get('directors', []) + recommended.get('creators', []))
    rec_cast     = set(recommended.get('cast', []))
    rec_keywords = set(recommended.get('keywords', []))

    all_genres, all_creators, all_cast, all_keywords = set(), set(), set(), set()
    for m in input_items:
        all_genres   |= set(m.get('genres', []))
        all_creators |= set(m.get('directors', []) + m.get('creators', []))
        all_cast     |= set(m.get('cast', []))
        all_keywords |= set(m.get('keywords', []))

    reasons = []
    shared_genres = rec_genres & all_genres
    if shared_genres:
        reasons.append(f"Genre match: {', '.join(sorted(shared_genres))}")
    shared_creators = rec_creators & all_creators
    if shared_creators:
        reasons.append(f"Same creator/director: {', '.join(sorted(shared_creators))}")
    shared_cast = rec_cast & all_cast
    if shared_cast:
        reasons.append(f"Shared actor(s): {', '.join(sorted(shared_cast))}")
    shared_kw = rec_keywords & all_keywords
    if shared_kw:
        reasons.append(f"Similar themes: {', '.join(sorted(shared_kw)[:4])}")
    if not reasons:
        reasons.append("Similar mood and storytelling style (semantic similarity)")
    return reasons

title_indices = {}
for idx, item in enumerate(db_items):
    title_indices.setdefault(item["title"].strip().casefold(), idx)
genre_sets = [frozenset(item.get("genres", [])) for item in db_items]


def rank_matches(seed_indices, top_k, candidate_indices=None):
    """Rank the same eligible catalog with FAISS cosine and genre Jaccard."""
    seed_titles = {db_items[idx]["title"].strip().casefold() for idx in seed_indices}
    candidates = range(len(db_items)) if candidate_indices is None else candidate_indices
    eligible = {idx for idx in candidates if db_items[idx]["title"].strip().casefold() not in seed_titles}

    profile = embeddings[seed_indices].mean(axis=0, dtype=np.float32).reshape(1, -1)
    faiss.normalize_L2(profile)
    # Exact search over the full catalog also supports evaluation on a filtered candidate set.
    scores, indices = index.search(profile, index.ntotal)
    semantic = [(int(idx), float(score)) for idx, score in zip(indices[0], scores[0]) if idx in eligible]

    seed_genres = [genre_sets[idx] for idx in seed_indices]

    def genre_score(idx):
        genres = genre_sets[idx]
        return sum(
            len(genres & seed) / len(genres | seed) if genres or seed else 0.0
            for seed in seed_genres
        ) / len(seed_genres)

    baseline = [(idx, genre_score(idx)) for idx in eligible]
    baseline.sort(key=lambda pair: (-pair[1], db_items[pair[0]]["title"].casefold(), pair[0]))

    return semantic[:top_k], baseline[:top_k]


class RecommendRequest(BaseModel):
    title: str | None = None
    titles: list[Annotated[str, Field(min_length=1)]] | None = Field(default=None, min_length=1, max_length=5)
    top_k: int = Field(default=8, ge=1, le=50)

    @model_validator(mode="after")
    def validate_titles(self):
        if (self.title is None) == (self.titles is None):
            raise ValueError("Provide either title or titles")
        supplied = self.titles if self.titles is not None else [self.title]
        if any(not title.strip() for title in supplied):
            raise ValueError("Titles cannot be blank")
        return self


@app.post("/recommend")
def get_recommendations(req: RecommendRequest):
    supplied = req.titles if req.titles is not None else [req.title]
    unique_titles = {title.strip().casefold(): title.strip() for title in supplied}
    missing = [title for key, title in unique_titles.items() if key not in title_indices]
    if missing:
        message = "Movie or TV series not found"
        detail = message if req.titles is None else {"message": message, "titles": missing}
        raise HTTPException(status_code=404, detail=detail)

    seed_indices = [title_indices[key] for key in unique_titles]
    input_items = [db_items[idx] for idx in seed_indices]
    semantic, baseline = rank_matches(seed_indices, req.top_k)

    return {
        "input": input_items[0],
        "inputs": input_items,
        "recommendations": [
            {**db_items[idx], "similarity": round(score, 4), "reasons": explain_match(input_items, db_items[idx])}
            for idx, score in semantic
        ],
        "genre_recommendations": [
            {
                "title": db_items[idx]["title"],
                "year": db_items[idx].get("year"),
                "tmdb_id": db_items[idx].get("tmdb_id"),
                "content_type": db_items[idx].get("content_type"),
                "score": round(score, 4),
            }
            for idx, score in baseline
        ],
        "meta": {"model": "SentenceTransformer FAISS GPU/CPU"},
    }
