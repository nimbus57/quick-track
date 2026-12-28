# Quick Track

A small, plain-web browser for the Hearthstone Battlegrounds minion pool, laid out like the in-game card list. No framework, no build step, no server.

## Using it

Open `index.html` in a browser.

- **View** (top left): **Minions** is the tavern's minion pool. **Extras** is the other cards the current pool deals in: tavern spells, and the tokens and spells pool cards give you (Chromadrakes, Blood Gems, Half-Shell, Lockbox, Choose One options…). The same filters work on both.
- **Layout:** **Boxes** groups cards by tribe, then tier. **List** is slimmer: one list per tier, ordered by tribe then A–Z, one small box per card with its tribe on it (plus a two-letter badge, e.g. `BE` for Beast; row colours just alternate to separate the tribes), and dual-tribe minions listed once (under their first tribe).
- **Left pane:** tier filter (All, Tier 1–7; in Extras also "No tier") and keyword filter, with counts.
- **Middle pane:** results. In the Boxes layout, one box per tribe (in Extras, spells get a "Spell" box), tiers nested inside, cards A–Z within each tier. With tribe = Any, empty boxes are hidden.
- **Right pane:** tribe filter (Any, a single tribe, All-type, or No tribe). Picking one tribe also shows the All-type box. Minions with two tribes appear in both boxes.
- **Card tiles:** name, attack/health (`4/6`) or a spell's gold cost, and printed keywords as chips coloured by group (combat, trigger, other).
- **Click a card** to see its tribe, stats and text in a centred pop-out; extra cards also say how they were found. Click it again, click outside, or press Esc to close.

## Files

```
index.html              page structure (three panes + pop-out)
style.css               all styling
app.js                  filtering, grouping, rendering, keywords, pop-out
data/bg-cards.js        card data: window.QUICK_TRACK_DATA = {...} (generated)
scripts/fetch_cards.py  downloads and filters the card data
CLAUDE.md               design notes, data field notes, open questions
```

## Updating the card data

After a game patch, run (Python 3, no extra packages):

```
python scripts/fetch_cards.py
```

This downloads the full card dump from HearthstoneJSON, keeps the Battlegrounds pool minions and the extra cards, and rewrites `data/bg-cards.js`. Options: `--inspect` lists the Battlegrounds fields in the dump; `--offline` re-filters the last download without fetching.

The data is loaded with a `<script>` tag rather than `fetch()`, which is why the page works when opened straight from disk.

## Credits

Card data from [HearthstoneJSON](https://hearthstonejson.com/). Hearthstone and its card data are © Blizzard Entertainment; this project is not affiliated with Blizzard.
