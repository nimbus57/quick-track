# Quick Track

A personal web tool for browsing Hearthstone Battlegrounds cards, loosely modelled on the
in-game card list: the current minion pool, filtered by tier, tribe and keyword.

**Goal:** a fast, targeted answer to questions that come up mid-round, which the in-game
viewer (cards only) can't give and Google is too slow and broad for. Being a card viewer is the
base for that. Weigh new features by how quickly they answer a real in-game question.

## Constraints

- Plain HTML, CSS and JavaScript. **No React, no frameworks, no build step, no bundler.**
- Python standard library only for scripts (no pip installs).
- Developed on Windows in VS Code, tracked with git (branch `main`, remote `origin` =
  https://github.com/nimbus57/quick-track).
- I'm getting back into programming and want to write parts of this myself. When adding
  something non-trivial, explain the approach and name the concepts involved; don't just
  drop in large blocks of code. Small, reviewable steps.
- Best practices win over my phrasing when I'm being non-technical about structure.

## Scope

Set by `is_pool_minion()` in the script, so widening scope (e.g. adding tavern spells) means
changing the script, not just app.js.

- **Minions only.** No tavern spells, trinkets, anomalies, quests, buddies or heroes.
- **Current rotation only** (`isBattlegroundsPoolMinion`). No rotated-out minions.
- **Solo and Duos.** Duos-exclusive minions are included, and not yet marked in the UI.

## Layout

```
index.html              three-pane page (tiers | results | tribes) + card pop-out
style.css
app.js                  filtering, grouping, rendering, keywords, pop-out
scripts/fetch_cards.py  downloads + filters card data
data/bg-cards.js        generated: `window.QUICK_TRACK_DATA = { meta, cards }`; committed, so patches diff in git
data/raw/               full HearthstoneJSON dump + source.json (git-ignored)
README.md               user-facing instructions
```

## Running

```
python scripts/fetch_cards.py             # download, then filter  (or: py ...; re-run after each patch)
python scripts/fetch_cards.py --offline   # re-filter the last download, no network
python scripts/fetch_cards.py --inspect   # list BG-related fields in the dump, then exit
```

Then open index.html directly. No server needed: the data is loaded with a `<script>` tag
(data/bg-cards.js, before app.js, both `defer`), not `fetch()`, so it works from file://.

## Data

Source: HearthstoneJSON, `https://api.hearthstonejson.com/v1/latest/enUS/cards.json`.
It holds every card in the game (heroes, hero powers, enchantments, etc.), so the script filters it.

The Battlegrounds fields are **not in HearthstoneJSON's official docs**. Confirmed with
`--inspect` on 2026-12-04; re-check after big patches:

| Field | Meaning |
|---|---|
| `techLevel` | tavern tier (1–7) |
| `isBattlegroundsPoolMinion` | `true` only for the **current rotation**; absent (not `false`) otherwise |
| `isBattlegroundsDuosExclusive` | `true` on Duos-only cards; absent otherwise |
| `races` | array of tribes. Use this, not `race`: for dual-tribe minions `race` holds only one. All-type = `"ALL"` |
| `battlegroundsAssociatedRaces` | tribe(s) a no-tribe minion is tied to (e.g. Hog Watcher → QUILBOAR); likely means it's only in lobbies with that tribe |
| `battlegroundsPremiumDbfId` | dbfId of the golden version (unused) |
| `isBattlegroundsPoolSpell` | tavern spell in the pool (unused; spells are out of scope) |

Counts in the 2026-12-22 data: **281 pool minions**, 28 of them Duos-only
(T1 23, T2 38, T3 51, T4 65, T5 58, T6 33, T7 13). Elemental has 27, the other nine tribes
24–25 each, plus 33 with no tribe, 4 All-type and 2 Naga. No two cards share a name.

`bg-cards.js` keeps the full card objects, so new *minion* views need no script change.

Known issue: the script assumes `latest` redirects to a build-numbered URL, but it doesn't, so
`meta.source` doesn't record which patch the data is from.

## Architecture

Modelled on the in-game card list: **three panes**.

- **Left:** tier filter, single choice: All, or one tier. Under it the keyword filter, single
  choice: All, or one keyword (`renderKeywordPicker()`, built from `KEYWORDS`). Keywords are
  grouped under coloured Combat / Trigger / Other headings, which double as the chip colour
  legend, A–Z within each group. The headings are options too (value = group key, e.g.
  `"combat"`): minions with any keyword in that group. Each option shows a count: minions you'd see if you picked it,
  given the current tier and tribe (dual-tribe minions count once). Then the data date.
- **Middle:** results, always grouped **tribe first, then tier**, a nested list. One box per
  tribe section, tier sub-groups inside it, cards A–Z within each tier.
- **Right:** tribe filter, single choice: Any, one tribe, All-type, or No tribe.

Flow in app.js: `cards → pick tribe sections → filter by tier and keyword → group by tier → render`.
`buildView()` returns `[{ tribe, count, tiers: [{ tier, cards }] }]` and the render functions
draw that. All three filters use one generic `renderRadioGroup()` (an option's `label` may be
text or an element). The per-filter tests `matchesTier()` / `hasKeyword()` are shared by
`buildView()` and `updateKeywordCounts()`, which `render()` calls so counts follow the filters.

Tribe rules (`sectionTribes()` / `tribesOf()`):
- Tribes come from the card's `races` (fallback `race`); no tribe → our own key `"NONE"`.
- Dual-tribe minions appear in both tribe sections.
- Tribe = Any → every tribe section: real tribes A–Z, then All-type, then No tribe.
- Tribe = one real tribe → that tribe's section **plus the All-type section**.
- Tribe = All-type or No tribe → just that section.
- Filtering uses the *printed* tribe (`races`). `battlegroundsAssociatedRaces` is not used yet
  (see open questions).
- A selected tribe with no cards at the selected tier shows "No minions at tier N." rather
  than disappearing.

Display names for tribe keys live in `TRIBE_LABELS` (e.g. `MECHANICAL` → "Mech").
"Any" (filter off) and "All-type" (the minion type) are deliberately labelled differently.

## Current state (v1)

- Three panes as above. Middle pane scrolls on its own; tribe titles are sticky.
  Below 45rem wide the panes stack: tiers, tribes, then results.
- Card tiles: name + attack/health ("2/4") on top; printed keywords as full-word chips below,
  coloured by group (combat / trigger / other; the keyword filter's headings are the legend), in the fixed order of
  `KEYWORDS` in app.js. Keywords come from `mechanics`, minus non-printed tags (`TRIGGER_VISUAL`,
  `AURA`, `END_OF_TURN_TRIGGER`). Resilient (`KEYWORD_RESILIENT`) and Mission (`BACON_MISSION`)
  only got tags in the 2026-12-22 data; before that they were regex-matched in `text`. Activate
  still has no tag, so it's the one keyword regex-matched in `text`. Other keywords must NOT be
  text-matched: text often only mentions a keyword ("Summon two Cublings with <b>Taunt</b>";
  Sin'dorei Straight Shot's "Remove ... <b>Resilient</b>" gave it a false chip). Keywords are
  computed once at startup into `state.keywordsById`; card objects stay untouched so the pop-out shows raw data.
- Card detail: each card tile is a `<button>`; clicking shows the card's raw JSON object
  (`JSON.stringify(card, null, 2)`, no reformatting) in a centred pop-out
  (`<div id="card-detail" popover="manual">`). Click the same card or anywhere outside to close;
  Esc closes; clicking another card switches. Closing is handled in JS (one delegated `click`
  listener on `document`) rather than the browser's built-in light dismiss, so "click the same
  card again" closes instead of reopening. The open card's tile(s) are highlighted (`.is-open`).
- Not yet shown on tiles: card text, art, golden versions, Duos-only marker. No animations.

## Roadmap (rough order)

1. Sanity-check counts per tier and tribe against the game.
2. ~~Keyword filter~~ (done: single choice, with counts). Maybe later: keyword *grouping*
   in the results, or picking several keywords.
3. Maybe: grey out filter options that would show nothing (keywords already have counts; tiers
   and tribes don't yet).
4. More card detail on tiles (text, maybe art).
5. Later: the full list of Battlegrounds cards, not just pool minions, to work with separately.
   Findings from the 2026-12-04 dump:
   - Tavern spells: `isBattlegroundsPoolSpell` (80 cards), same kind of flag as the minions.
   - 47 pool minions link a related card (token or spell) via `battlegroundsRelatedCard`
     (a dbfId, e.g. Sewer Rat → Half-Shell). The rest are only named in `text`, so finding
     those means fuzzy name-matching.
   - `set: "BATTLEGROUNDS"` covers 6,173 cards (heroes, enchantments, trinkets, anomalies,
     goldens, rotated-out cards). Too broad alone; filter by `type` and other fields.

## Open questions (decide before the relevant step)

- Duos-only minions are in the pool now: mark them on tiles, or add a Solo / Duos toggle?
- Tavern spells, trinkets, anomalies, quests: still out, or add some later?
- No-tribe minions with `battlegroundsAssociatedRaces` (3 in the 2026-12-04 data): also show
  them inside their associated tribe's section (marked), or only under No tribe (current)?
- Naga only appears on 2 dual-tribe minions, so it gets a tiny section. Keep it as its own tribe,
  or hide tribes with very few cards?
