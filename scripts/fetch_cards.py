"""
Quick Track - fetch and filter Hearthstone Battlegrounds card data.

Downloads the full card dump from HearthstoneJSON, keeps only minions in the
current Solo Battlegrounds tavern pool, and writes them to data/bg-cards.json.

Usage (run from the project root):
    python scripts/fetch_cards.py              download, then filter
    python scripts/fetch_cards.py --offline    re-filter the last download (no network)
    python scripts/fetch_cards.py --inspect    print the Battlegrounds-related fields
                                               found in the dump, then exit

Only the Python standard library is used, so nothing needs installing.
"""

import argparse
import json
import sys
import urllib.request
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

SOURCE_URL = "https://api.hearthstonejson.com/v1/latest/enUS/cards.json"

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"           # full dump lives here (git-ignored)
RAW_CARDS = RAW_DIR / "cards.json"
RAW_SOURCE = RAW_DIR / "source.json"      # remembers which build was downloaded
OUT_PATH = ROOT / "data" / "bg-cards.json"


def download():
    """Fetch the full dump and save it, plus a note of where it came from."""
    print(f"Downloading {SOURCE_URL} ...")
    request = urllib.request.Request(SOURCE_URL, headers={"User-Agent": "quick-track"})
    with urllib.request.urlopen(request) as response:
        # "latest" redirects to a URL containing the game build number,
        # so the final URL records exactly which patch this data is from.
        final_url = response.geturl()
        body = response.read()

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    RAW_CARDS.write_bytes(body)
    source = {
        "url": final_url,
        "fetchedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    RAW_SOURCE.write_text(json.dumps(source, indent=2), encoding="utf-8")
    print(f"Saved {len(body) / 1_000_000:.1f} MB from {final_url}")


def load_raw():
    if not RAW_CARDS.exists():
        sys.exit("No downloaded dump found. Run without --offline first.")
    cards = json.loads(RAW_CARDS.read_text(encoding="utf-8"))
    source = {"url": SOURCE_URL, "fetchedAt": None}
    if RAW_SOURCE.exists():
        source = json.loads(RAW_SOURCE.read_text(encoding="utf-8"))
    return cards, source


def is_pool_minion(card):
    """A minion Bob's Tavern can offer in Solo, in the current rotation.

    isBattlegroundsPoolMinion is only set on the current rotation (rotated-out
    minions lack it). Duos-only minions carry isBattlegroundsDuosExclusive.
    Field names come from HearthstoneJSON and are not in its official docs;
    run --inspect after a fresh download to confirm they still exist.
    """
    return (
        card.get("type") == "MINION"
        and card.get("isBattlegroundsPoolMinion") is True
        and not card.get("isBattlegroundsDuosExclusive")
        and isinstance(card.get("techLevel"), int)
    )


def inspect(cards):
    """Show which Battlegrounds-looking fields exist, and a few example cards."""
    bg_keys = Counter()
    for card in cards:
        for key in card:
            if "battleground" in key.lower() or key in ("techLevel", "races", "race"):
                bg_keys[key] += 1

    print(f"{len(cards)} cards in dump.\n\nBattlegrounds-related fields (cards that have them):")
    for key, count in bg_keys.most_common():
        print(f"  {key:<35} {count}")

    pool = [c for c in cards if is_pool_minion(c)]
    print(f"\n{len(pool)} cards pass is_pool_minion(). First 5:")
    for card in pool[:5]:
        shown = {k: card[k] for k in card if k in bg_keys or k in ("id", "name", "type")}
        print("  " + json.dumps(shown))


def build(cards, source):
    pool = [c for c in cards if is_pool_minion(c)]
    if not pool:
        sys.exit("Zero pool minions found - field names may have changed. Run with --inspect.")

    pool.sort(key=lambda c: (c["techLevel"], c["name"].lower()))

    dupes = [name for name, n in Counter(c["name"] for c in pool).items() if n > 1]
    if dupes:
        print(f"Note: {len(dupes)} names appear more than once: {dupes[:5]}")

    output = {
        "meta": {
            "source": source["url"],
            "fetchedAt": source["fetchedAt"],
            "count": len(pool),
        },
        # Full card objects are kept so later views (tribes, keywords, text)
        # need no change to this script.
        "cards": pool,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    # sort_keys + indent keeps the file stable, so git diffs between
    # patches show only real card changes.
    OUT_PATH.write_text(json.dumps(output, indent=2, sort_keys=True, ensure_ascii=False) + "\n",
                        encoding="utf-8")

    per_tier = Counter(c["techLevel"] for c in pool)
    summary = ", ".join(f"T{t}: {per_tier[t]}" for t in sorted(per_tier))
    print(f"Wrote {len(pool)} minions to {OUT_PATH.relative_to(ROOT)}  ({summary})")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--offline", action="store_true", help="re-use the last download")
    parser.add_argument("--inspect", action="store_true", help="print BG fields and exit")
    args = parser.parse_args()

    if not args.offline:
        download()
    cards, source = load_raw()

    if args.inspect:
        inspect(cards)
    else:
        build(cards, source)


if __name__ == "__main__":
    main()
