"""Compare the production rankers on MovieLens latest-small."""
import argparse
import csv
import json
from collections import defaultdict
from pathlib import Path

from main import db_items, rank_matches


def evaluate(movielens_dir, top_k, seed_count):
    by_tmdb_id = {
        item["tmdb_id"]: idx for idx, item in enumerate(db_items)
        if item["content_type"] == "Movie"
    }
    with (movielens_dir / "links.csv").open(encoding="utf-8", newline="") as handle:
        linked = {
            int(row["movieId"]): by_tmdb_id[int(row["tmdbId"])]
            for row in csv.DictReader(handle)
            if row["tmdbId"] and int(row["tmdbId"]) in by_tmdb_id
        }

    histories = defaultdict(list)
    with (movielens_dir / "ratings.csv").open(encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            movie_id = int(row["movieId"])
            if movie_id in linked:
                histories[int(row["userId"])].append(
                    (int(row["timestamp"]), movie_id, float(row["rating"]))
                )

    linked_catalog = set(linked.values())
    ranks = {"semantic": [], "genre_only": []}
    for history in histories.values():
        ordered = sorted(history)
        target = next((entry for entry in reversed(ordered) if entry[2] >= 4), None)
        if target is None:
            continue

        # Strictly earlier ratings avoid treating same-timestamp ratings as prior history.
        prior = [entry for entry in ordered if entry[0] < target[0]]
        target_idx = linked[target[1]]
        seen = {linked[movie_id] for _, movie_id, _ in prior}
        if target_idx in seen:
            continue
        recent_likes = dict.fromkeys(linked[movie_id] for _, movie_id, rating in reversed(prior) if rating >= 4)
        if len(recent_likes) < seed_count:
            continue

        seeds = list(recent_likes)[:seed_count]
        lists = rank_matches(seeds, top_k, linked_catalog - seen)
        for name, ranking in zip(ranks, lists):
            rank = next((position for position, (idx, _) in enumerate(ranking, 1) if idx == target_idx), 0)
            ranks[name].append(rank)

    users = len(ranks["semantic"])
    if not users:
        raise ValueError("No MovieLens users match the holdout criteria")
    return {
        "users": users,
        "linked_catalog_movies": len(linked_catalog),
        "seed_count": seed_count,
        "top_k": top_k,
        "metrics": {
            name: {
                "hits": sum(rank > 0 for rank in positions),
                "hit_rate": sum(rank > 0 for rank in positions) / users,
                "mrr": sum(1 / rank for rank in positions if rank) / users,
            }
            for name, positions in ranks.items()
        },
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("movielens_dir", type=Path, help="Extracted MovieLens latest-small directory")
    parser.add_argument("--top-k", type=int, default=10, choices=range(1, 51), metavar="1–50")
    parser.add_argument("--seeds", type=int, default=3, choices=range(1, 6), metavar="1–5")
    args = parser.parse_args()
    print(json.dumps(evaluate(args.movielens_dir, args.top_k, args.seeds), indent=2))
