# Quick Track

Browse the current Hearthstone Battlegrounds (Solo) minion pool, grouped by tier.

## Setup

1. Get the card data (needs Python 3, no extra packages):

   ```
   python scripts/fetch_cards.py
   ```

   After a game patch, run it again. `--inspect` shows which Battlegrounds fields the dump has;
   `--offline` re-filters the last download without fetching.

2. Serve the folder and open it:

   ```
   python -m http.server
   ```

   Then visit http://localhost:8000. Opening `index.html` directly won't work, because browsers
   block `fetch()` on `file://` pages.

Card data comes from [HearthstoneJSON](https://hearthstonejson.com/). Hearthstone and its card
data are © Blizzard Entertainment; this project is not affiliated with Blizzard.
