#!/usr/bin/env python3
import os
import json
import shutil
import numpy as np
import faiss
from sentence_transformers import SentenceTransformer

def content_to_text(item: dict) -> str:
    parts = [
        " ".join(item.get("genres", [])),
        " ".join(item.get("genres", [])),
        " ".join(item.get("directors", [])),
        " ".join(item.get("creators", [])),
        " ".join(item.get("cast", [])[:5]),
        item.get("plot", ""),
        " ".join(item.get("keywords", [])),
    ]
    return " ".join(p for p in parts if p).strip()

print("Loading media_database.json...")
with open("media_database.json", "r") as f:
    media_db = json.load(f)

db_items = list(media_db.values())
print(f"Total entries to encode: {len(db_items)}")

texts = [content_to_text(m) for m in db_items]
titles = [m["title"] for m in db_items]

print("Loading model on CPU...")
model = SentenceTransformer("all-mpnet-base-v2", device="cpu")
print("Encoding vectors...")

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

print(f"Building FAISS index with {index.ntotal} vectors...")
faiss.write_index(index, "media.faiss")
np.save("embeddings.npy", embeddings)
with open("media_titles.json", "w") as f:
    json.dump(titles, f)

print("Saved media.faiss, embeddings.npy, media_titles.json")

# Sync to frontend public
if os.path.exists("../frontend/public"):
    shutil.copy("media_titles.json", "../frontend/public/media_titles.json")
    print("Synced media_titles.json to frontend/public/media_titles.json")

print("Done successfully!")
