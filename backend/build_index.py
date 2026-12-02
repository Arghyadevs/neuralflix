#!/usr/bin/env python3
import os
import sys

# Critical for macOS Apple Silicon (ARM64) to prevent OpenMP thread collision segfault
os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"
os.environ["TOKENIZERS_PARALLELISM"] = "false"
os.environ["OMP_NUM_THREADS"] = "1"

import torch
torch.set_num_threads(1)

import json
import shutil
import time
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

def main():
    print("=== NeuralFlix FAISS Index Builder ===", flush=True)

    db_path = "media_database.json"
    with open(db_path, "r") as f:
        media_db = json.load(f)

    db_items = list(media_db.values())
    print(f"Total entries loaded: {len(db_items)}", flush=True)

    texts = [content_to_text(m) for m in db_items]
    titles = [m.get("title", "") for m in db_items]

    print("Loading SentenceTransformer model ('all-mpnet-base-v2')...", flush=True)
    model = SentenceTransformer("all-mpnet-base-v2", device="cpu")

    print(f"Encoding {len(texts)} entries in batches of 64...", flush=True)
    start_time = time.time()

    embeddings = model.encode(
        texts,
        batch_size=64,
        show_progress_bar=True,
        normalize_embeddings=True,
        convert_to_numpy=True
    )

    elapsed = time.time() - start_time
    print(f"Encoding completed in {elapsed:.1f}s! Shape: {embeddings.shape}", flush=True)

    dim = embeddings.shape[1]
    index = faiss.IndexFlatIP(dim)
    index.add(embeddings.astype("float32"))
    print(f"Built FAISS IndexFlatIP with {index.ntotal} vectors (dim={dim})", flush=True)

    faiss.write_index(index, "media.faiss")
    np.save("embeddings.npy", embeddings)
    with open("media_titles.json", "w") as f:
        json.dump(titles, f)
    print("Saved: media.faiss, embeddings.npy, media_titles.json", flush=True)

    # Sync to frontend
    frontend_public = "../frontend/public"
    if os.path.exists(frontend_public):
        shutil.copy("media_titles.json", os.path.join(frontend_public, "media_titles.json"))
        print(f"Synced media_titles.json to {frontend_public}/media_titles.json", flush=True)

    print(f"=== Successfully indexed {index.ntotal} titles with neural vectors! ===", flush=True)

if __name__ == "__main__":
    main()
