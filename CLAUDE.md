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

Set by `is_pool_minion()` and `find_extras()` in the script, so widening scope means
changing the script, not just app.js.

- **Two views.** *Minions*: the tavern's minion pool. *Extras*: tavern spells in the pool, plus
  the tokens and spells the pool gives you (see "Extra cards" below).
- **Not included:** trinkets, anomalies, quests, buddies, heroes, Timewarped cards. These have
  no current-rotation flag in the data (checked 2026-12-25), so including them would mean
  including every rotated-out one too.
- **Current rotation only** (`isBattlegroundsPoolMinion` / `isBattlegroundsPoolSpell`).
- **Solo and Duos.** Duos-exclusive cards are included, and not yet marked in the UI.

## Layout

```
index.html              three-pane page (tiers | results | tribes) + card pop-out
style.css
app.js                  filtering, grouping, rendering, keywords, pop-out
scripts/fetch_cards.py  downloads + filters card data
data/bg-cards.js        generated: `window.QUICK_TRACK_DATA = { meta, cards, extras, extraFoundVia }`; committed, so patches diff in git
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
| `isBattlegroundsPoolSpell` | `true` for tavern spells in the current pool, `false` for other `BATTLEGROUND_SPELL`s |
| `battlegroundsRelatedCard` | dbfId of a card this one gives you (token or spell); used to find extras |
| `battlegroundsTimewarpCard` | `1` on Timewarped minions/spells (no rotation flag; unused) |

Counts in the 2026-12-22 data: **281 pool minions**, 28 of them Duos-only
(T1 23, T2 38, T3 51, T4 65, T5 58, T6 33, T7 13). Elemental has 27, the other nine tribes
24–25 each, plus 33 with no tribe, 4 All-type and 2 Naga. No two cards share a name.

`bg-cards.js` keeps the full card objects, so new *minion* views need no script change.

### Extra cards (`find_extras()`)

No rotation flag exists for tokens, so the script starts from the current pool (pool minions
and pool spells) and follows what they point to. Every card found is followed in turn (a graph
search), so chains work. A link is one of:

| `via` | Rule | Example |
|---|---|---|
| `pool` | tavern spell in the pool | Fortify |
| `linked` | `battlegroundsRelatedCard` | Sewer Rat → Half-Shell |
| `id` | id is the parent's id + `t`/`_t` + optional digit | BG30_123 → BG30_123t "Dig In" |
| `text` | a card's name appears in the text (plural ok; pool names claim their own text first, so "Sewer Rats" doesn't match "Rat"; a name followed by `:` / `(3):` is a keyword, not a card) | "Get a Blood Gem" |
| `group` | bold term no card is called, matching the end of card names | "a random **Chromadrake**" → Blue Chromadrake… |

Targets: BG-set minions and spells, not golden, not pool minions, no `[DNT]` names, no
hero or anomaly cards (`HERO` / `Anomaly` in the id). `extraFoundVia` records the first link
found per card; the pop-out shows it. 2026-12-22 data: **119 extras** (pool 81, linked 13,
id 13, text 6, group 6). Blood Gem has 4 cards with the same name (plain, Divine Shield,
Reborn, Taunt variants).

Known issue (accepted): the script assumes `latest` redirects to a build-numbered URL, but it
doesn't, so `meta.source` doesn't record which patch the data is from.

## Architecture

Modelled on the in-game card list: **three panes**.

- **Left:** tier filter, single choice: All, or one tier. Under it the keyword filter, single
  choice: All, or one keyword (`renderKeywordPicker()`, built from `KEYWORDS`). Keywords are
  grouped under coloured Combat / Trigger / Other headings, which double as the chip colour
  legend, A–Z within each group. The headings are options too (value = group key, e.g.
  `"combat"`): minions with any keyword in that group. Each option shows a count: minions you'd see if you picked it,
  given the current tier and tribe (dual-tribe minions count once). Then the data date.
- **Middle:** results. Boxes layout (default): grouped **tribe first, then tier**, a nested list. One box per
  tribe section, tier sub-groups inside it, cards A–Z within each tier.
- **Right:** tribe filter, single choice: Any, one tribe, All-type, or No tribe.

**Layout** (under View): Boxes / List, `LAYOUTS` + `state.layout`. List is the slim one: a box
per tier, one list in CSS columns ordered by tribe then A–Z, one outlined row per card
(two-letter tribe badge from `tribeAbbr()`, name + chips, tribe, stats), dual-tribe
minions once, under their first tribe that's being shown (`listTribe()`). Each tribe's run of rows
is tinted with the next of 4 cycling colours (`.block-0`–`.block-3`), only so neighbouring tribes
differ; a colour doesn't stand for a tribe.
Same filters: `buildList()` / `renderListTier()` sit beside `buildView()` /
`renderTribeSection()`, sharing `groupByTier()` and `cardButton()`; `renderResults()` picks.

**View** (top of the left pane): Minions / Extras, a radio group like the others. `VIEWS`
holds each view's card list; `setView()` puts it in `state.cards`, recomputes `state.tribes` /
`state.tiers`, rebuilds the tier and tribe pickers, and keeps the tier/tribe choice if the new
view has it. Everything downstream only reads `state.cards`, so all filters work on both views.
Non-minions get the tribe key `SPELL` ("Spell" section); cards with no `techLevel` get
`NO_TIER` ("No tier", sorted last, via `tierOf()`). Spell tiles show gold cost, not stats.
With Tribe = Any, empty tribe sections are hidden.

Flow in app.js: `view's cards → pick tribe sections → filter by tier and keyword → group by tier → render`.
`buildView()` returns `[{ tribe, count, tiers: [{ tier, cards }] }]` and the render functions
draw that. All three filters use one generic `renderRadioGroup()` (an option's `label` may be
text or an element). The per-filter tests `matchesTier()` / `hasKeyword()` are shared by
`buildView()`, `buildList()` and `updateKeywordCounts()`, which `render()` calls so counts follow the filters.

Tribe rules (`sectionTribes()` / `tribesOf()`):
- Tribes come from the card's `races` (fallback `race`); no tribe → our own key `"NONE"`.
- Dual-tribe minions appear in both tribe sections.
- Tribe = Any → every tribe section: real tribes A–Z, then All-type, then No tribe.
- Tribe = one real tribe → that tribe's section **plus the All-type section**.
- Tribe = All-type or No tribe → just that section.
- Filtering uses the *printed* tribe (`races`). `battlegroundsAssociatedRaces` is not used yet
  (see open questions).
- A selected tribe with no cards at the selected tier shows "No minions at tier N." rather
  than disappearing. (Under Any, empty sections are hidden.)

Display names for tribe keys live in `TRIBE_LABELS` (e.g. `MECHANICAL` → "Mech").
"Any" (filter off) and "All-type" (the minion type) are deliberately labelled differently.

## Current state (v1)

- Three panes as above, two views (Minions / Extras). Middle pane scrolls on its own; tribe titles are sticky.
  Below 45rem wide the panes stack: tiers, tribes, then results.
- Card tiles: name + attack/health ("2/4") on top; printed keywords as full-word chips below,
  coloured by group (combat / trigger / other; the keyword filter's headings are the legend), in the fixed order of
  `KEYWORDS` in app.js. Keywords come from `mechanics`, minus non-printed tags (`TRIGGER_VISUAL`,
  `AURA`, `END_OF_TURN_TRIGGER`). Resilient (`KEYWORD_RESILIENT`) and Mission (`BACON_MISSION`)
  only got tags in the 2026-12-22 data; before that they were regex-matched in `text`. Activate
  still has no tag, so it's the one keyword regex-matched in `text`. Other keywords must NOT be
  text-matched: text often only mentions a keyword ("Summon two Cublings with <b>Taunt</b>";
  Sin'dorei Straight Shot's "Remove ... <b>Resilient</b>" gave it a false chip). Keywords are
  computed once at startup into `state.keywordsById`; card objects stay untouched.
- Card detail: each card tile is a `<button>`; clicking shows a header
  (`Name : Tribe : attack/health`, gold cost for spells) and the card's text
  (`cardTextNodes()`, keeps bold, drops other markup), and for extra cards a line saying how
  the script found it (`FOUND_VIA_TEXT`), in a centred pop-out
  (`<div id="card-detail" popover="manual">`). Click the same card or anywhere outside to close;
  Esc closes; clicking another card switches. Closing is handled in JS (one delegated `click`
  listener on `document`) rather than the browser's built-in light dismiss, so "click the same
  card again" closes instead of reopening. The open card's tile(s) are highlighted (`.is-open`).
- Not yet shown on tiles: card text, art, golden versions, Duos-only marker. No animations.

## Roadmap (rough order)

1. Sanity check, by hand (Jeremy, in the app):
   a. Go through every card in the Minions view against the game (incl. counts per tier and tribe).
   b. Then the Extras cards that have no current-rotation flag: everything not `via: "pool"`
      (38 in the 2026-12-22 data). Each card's pop-out says how it was found. Wrong matches
      mean a rule in `find_extras()` needs tightening.
2. **Search.** Likely the most important feature: typing a name beats clicking through
   filters mid-round. To decide: name only or card text too; one view or both.
3. ~~Keyword filter~~ (done: single choice, with counts). Maybe later: keyword *grouping*
   in the results, or picking several keywords.
4. Maybe: grey out filter options that would show nothing (keywords already have counts; tiers
   and tribes don't yet).
5. More card detail on tiles (text, maybe art).
6. ~~Extra cards~~ (first cut done: Extras view, see "Extra cards" under Data). Next:
   check the list against the game; maybe trinkets / anomalies / Timewarped if a rotation
   source turns up. `set: "BATTLEGROUNDS"` covers 6,174 cards (heroes, enchantments, trinkets,
   anomalies, goldens, rotated-out cards), too broad alone.
7. Mark Duos-only cards on tiles (decided: a marker, no Solo / Duos toggle).

## Decisions (2026-12-25)

- Duos-only cards: a marker on the tile, no Solo / Duos toggle (roadmap 7).
- No-tribe minions with `battlegroundsAssociatedRaces` (e.g. Hog Watcher): only under No tribe
  for now. Tying them into their tribe's section probably makes sense, but not yet.
- Naga stays its own tribe, even with only 2 cards.
- `meta.source` not recording the patch: fine as is.
- List rows keep both the two-letter tribe badge and the full tribe name (2026-12-28): the full
  name helps anyone who doesn't know the abbreviations.

## Open questions (decide before the relevant step)

- Trinkets, anomalies, quests, Timewarped: the data has no rotation flag for them. Add them
  all (rotated-out ones included), find another source, or keep them out?
