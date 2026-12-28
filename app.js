// Quick Track - Hearthstone Battlegrounds card browser
// Plain JavaScript, no framework, no build step.
//
// Flow:  view's cards -> pick tribe sections -> filter by tier and keyword -> group by tier -> render
// Two views (VIEWS): pool minions, and extra cards (pool spells, tokens, generated spells).
"use strict";

// Card data comes from data/bg-cards.js (loaded by index.html before this file),
// which sets window.QUICK_TRACK_DATA. Loading it as a script rather than with
// fetch() means the page also works when opened straight from disk.

// ---------------------------------------------------------------------------
// Tribes
//
// Tribe keys come from HearthstoneJSON's `races` field (e.g. "BEAST", "ALL").
// "NONE" is our own key for minions with no tribe.
// ---------------------------------------------------------------------------

const ANY = "any";        // tribe or keyword filter switched off
const ALL_TYPE = "ALL";   // the "All" minion type (counts as every tribe in game)
const NONE = "NONE";      // no tribe
const SPELL = "SPELL";    // not a minion: spells get their own section (extra cards view)

// Display names where the data's key isn't what the game shows.
const TRIBE_LABELS = {
  MECHANICAL: "Mech",
  ALL: "All-type",
  NONE: "No tribe",
  SPELL: "Spell",
};

function tribeLabel(key) {
  return TRIBE_LABELS[key] ?? key.charAt(0) + key.slice(1).toLowerCase();
}

// "BE" for Beast: the first two letters of the display name (all different so far).
function tribeAbbr(key) {
  return tribeLabel(key).slice(0, 2).toUpperCase();
}

// Every tribe a card belongs to. Dual-tribe minions return two keys,
// so they appear in both tribe sections.
function tribesOf(card) {
  if (card.type !== "MINION") return [SPELL];
  const races = card.races ?? (card.race ? [card.race] : []);
  return races.length > 0 ? races : [NONE];
}

// All tribe keys in the data: real tribes A-Z, then All-type, No tribe, Spell.
function collectTribes(cards) {
  const found = new Set(cards.flatMap(tribesOf));
  const special = [ALL_TYPE, NONE, SPELL].filter((key) => found.has(key));
  const normal = [...found].filter((key) => !special.includes(key)).sort();
  return [...normal, ...special];
}

// Which tribe sections to show for the current tribe choice.
function sectionTribes() {
  if (state.tribe === ANY) return state.tribes;
  if (state.tribe === ALL_TYPE || state.tribe === NONE || state.tribe === SPELL) return [state.tribe];
  // A single real tribe: show it, plus All-type minions (they count as it too).
  return state.tribes.includes(ALL_TYPE) ? [state.tribe, ALL_TYPE] : [state.tribe];
}

// ---------------------------------------------------------------------------
// Keywords
//
// The printed keywords shown as chips on each card, in display order.
// `group` sets the chip colour (see .kw-* in style.css).
//
// Most come from the card's `mechanics` array. We skip tags that aren't
// printed keywords (TRIGGER_VISUAL, AURA, END_OF_TURN_TRIGGER).
// Activate never appears in `mechanics`, only in the card's text, so it's
// matched with a regular expression instead (`pattern`). Avoid that where a tag
// exists: text often *mentions* a keyword without the card having it
// ("Summon two Cublings with <b>Taunt</b>"). Resilient and Mission were
// text-matched too until their tags appeared (Dec 2026 data).
// ---------------------------------------------------------------------------

const KEYWORDS = [
  // combat: how the minion fights or survives
  { label: "Taunt",           group: "combat",  tag: "TAUNT" },
  { label: "Divine Shield",   group: "combat",  tag: "DIVINE_SHIELD" },
  { label: "Reborn",          group: "combat",  tag: "REBORN" },
  { label: "Windfury",        group: "combat",  tag: "WINDFURY" },
  { label: "Venomous",        group: "combat",  tag: "VENOMOUS" },
  { label: "Stealth",         group: "combat",  tag: "STEALTH" },
  { label: "Resilient",       group: "combat",  tag: "KEYWORD_RESILIENT" },
  // trigger: when the effect happens
  { label: "Battlecry",       group: "trigger", tag: "BATTLECRY" },
  { label: "Deathrattle",     group: "trigger", tag: "DEATHRATTLE" },
  { label: "Start of Combat", group: "trigger", tag: "START_OF_COMBAT" },
  { label: "Rally",           group: "trigger", tag: "BACON_RALLY" },
  { label: "Avenge",          group: "trigger", tag: "AVENGE" },
  // other
  { label: "Magnetic",        group: "other",   tag: "MAGNETIC" },
  { label: "Choose One",      group: "other",   tag: "CHOOSE_ONE" },
  { label: "Discover",        group: "other",   tag: "DISCOVER" },
  { label: "Activate",        group: "other",   pattern: /<b>Activate \(\d+\):/ },
  { label: "Mission",         group: "other",   tag: "BACON_MISSION" },
];

// The keyword groups, in display order, with their headings in the keyword filter.
const KEYWORD_GROUPS = [
  { group: "combat",  label: "Combat" },
  { group: "trigger", label: "Trigger" },
  { group: "other",   label: "Other" },
];

function keywordsOf(card) {
  const mechanics = card.mechanics ?? [];
  const text = card.text ?? "";
  return KEYWORDS.filter((kw) =>
    kw.tag ? mechanics.includes(kw.tag) : kw.pattern.test(text)
  );
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

// The two lists you can browse. Filled in by init() from the data file.
const VIEWS = {
  pool:   { label: "Minions", cards: [], noun: "minions" },
  extras: { label: "Extras",  cards: [], noun: "cards" },
};

// The two ways to draw the results. Both use the same filters.
const LAYOUTS = {
  boxes: { label: "Boxes" }, // a box per tribe, tiers inside, cards as tiles
  list:  { label: "List" },  // a box per tier, one list ordered by tribe, tribe on each row
};

const state = {
  view: "pool",   // key of VIEWS
  layout: "boxes", // key of LAYOUTS
  cards: [],      // the current view's cards; everything below works on these
  tribes: [],     // every tribe key in the current view
  tiers: [],      // every tier in the current view (numbers, then NO_TIER)
  tier: "all",    // "all", a tier number or NO_TIER
  tribe: ANY,     // ANY or a tribe key
  keyword: ANY,   // ANY, a keyword label ("Taunt") or a keyword group ("combat")
  cardsById: new Map(),    // card id -> full card object, for the detail pop-out
  keywordsById: new Map(), // card id -> [keyword], worked out once at startup
  foundVia: {},            // extra card id -> { via, from }: how the script found it
};

// ---------------------------------------------------------------------------
// Tiers
//
// Pool minions all have a tier (techLevel); many extra cards (generated spells)
// don't, so they go in a "No tier" group, listed last.
// ---------------------------------------------------------------------------

const NO_TIER = "none";

function tierOf(card) {
  return card.techLevel ?? NO_TIER;
}

function tierLabel(tier) {
  return tier === NO_TIER ? "No tier" : `Tier ${tier}`;
}

// Sort order: numbers ascending, NO_TIER after them.
const tierRank = (tier) => (tier === NO_TIER ? Infinity : tier);
const byTierRank = (a, b) => tierRank(a) - tierRank(b);

// ---------------------------------------------------------------------------
// Building the results
//   Boxes layout: buildView() -> [{ tribe, count, tiers: [{ tier, cards }] }]
//   List layout:  buildList() -> [{ tier, cards }]
// ---------------------------------------------------------------------------

const byName = (a, b) => a.name.localeCompare(b.name);

// One small test per filter, shared by buildView() and the keyword counts.
function matchesTier(card) {
  return state.tier === "all" || tierOf(card) === state.tier;
}

// True if the card belongs in any of the tribe sections being shown.
function matchesTribe(card) {
  const tribes = sectionTribes();
  return tribesOf(card).some((tribe) => tribes.includes(tribe));
}

// `choice` is ANY, a keyword label ("Taunt") or a whole group ("combat").
// Group keys are lowercase and labels capitalised, so they can't clash.
function hasKeyword(card, choice) {
  return (
    choice === ANY ||
    state.keywordsById.get(card.id).some((kw) => kw.label === choice || kw.group === choice)
  );
}

// How a keyword choice reads in text: "Taunt", or "a Combat keyword".
function keywordChoiceLabel(choice) {
  const group = KEYWORD_GROUPS.find((g) => g.group === choice);
  return group ? `a ${group.label} keyword` : choice;
}

// Split cards into [{ tier, cards }], tiers in order, cards A-Z unless another
// comparison function is passed in.
function groupByTier(cards, compare = byName) {
  const byTier = new Map(); // tier -> cards
  for (const card of cards) {
    const tier = tierOf(card);
    if (!byTier.has(tier)) byTier.set(tier, []);
    byTier.get(tier).push(card);
  }
  return [...byTier.keys()]
    .sort(byTierRank)
    .map((tier) => ({ tier, cards: byTier.get(tier).sort(compare) }));
}

// The tribe a card is listed under in the List layout: the first of its tribes
// that's being shown. (A dual-tribe minion appears only once there.)
function listTribe(card) {
  const tribes = sectionTribes();
  return tribesOf(card).find((tribe) => tribes.includes(tribe));
}

// Same order as the boxes: by tribe, then A-Z.
function buildList() {
  const tribes = sectionTribes();
  const tribeRank = (card) => tribes.indexOf(listTribe(card));
  const byTribeThenName = (a, b) => tribeRank(a) - tribeRank(b) || byName(a, b);
  return groupByTier(
    state.cards.filter(
      (card) => matchesTribe(card) && matchesTier(card) && hasKeyword(card, state.keyword)
    ),
    byTribeThenName
  );
}

function buildView() {
  return sectionTribes().map((tribe) => {
    const cards = state.cards.filter(
      (card) =>
        tribesOf(card).includes(tribe) && matchesTier(card) && hasKeyword(card, state.keyword)
    );
    return { tribe, count: cards.length, tiers: groupByTier(cards) };
  });
}

// ---------------------------------------------------------------------------
// Rendering the middle pane
// ---------------------------------------------------------------------------

const cardPane = document.getElementById("card-pane");

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Attack/health ("2/4") for a minion, gold cost ("3 gold") for a spell.
function statsOf(card) {
  return card.type === "MINION"
    ? `${card.attack ?? "?"}/${card.health ?? "?"}`
    : `${card.cost ?? "?"} gold`;
}

// "Beast", or "Demon, Naga" for a dual-tribe minion.
function tribeText(card) {
  return tribesOf(card).map(tribeLabel).join(", ");
}

function keywordChips(card) {
  return state.keywordsById.get(card.id).map((kw) => el("span", `kw kw-${kw.group}`, kw.label));
}

// The clickable part of a tile or row. The click listener and markOpenCard()
// rely on the "card" class and the card id, so both layouts get them here.
// A <button> rather than a clickable <li>: works with keyboard (Tab/Enter) for free.
function cardButton(card, className) {
  const button = el("button", className);
  button.type = "button";
  button.dataset.cardId = card.id; // looked up in state.cardsById on click
  return button;
}

function renderTierGroup({ tier, cards }) {
  const group = el("div", "tier-group");
  const heading = el("h3", null, `${tierLabel(tier)} `);
  heading.append(el("span", "count", `(${cards.length})`));

  const list = el("ul", "cards");
  for (const card of cards) {
    const button = cardButton(card, "card");

    // Top line: name on the left, stats on the right.
    const top = el("span", "card-top");
    top.append(el("span", "card-name", card.name), el("span", "card-stats", statsOf(card)));
    button.append(top);

    // Keyword chips underneath, if the card has any.
    const chips = keywordChips(card);
    if (chips.length > 0) {
      const chipRow = el("span", "card-keywords");
      chipRow.append(...chips);
      button.append(chipRow);
    }

    const item = el("li");
    item.append(button);
    list.append(item);
  }

  group.append(heading, list);
  return group;
}

function renderTribeSection({ tribe, count, tiers }) {
  const box = el("section", "result-box");
  const heading = el("h2", null, `${tribeLabel(tribe)} `);
  heading.append(el("span", "count", `(${count})`));
  box.append(heading);

  if (tiers.length === 0) {
    // e.g. "No minions.", "No minions at tier 3.", "No cards with no tier with Taunt."
    const where =
      state.tier === "all" ? "" : state.tier === NO_TIER ? " with no tier" : ` at tier ${state.tier}`;
    const withKw = state.keyword === ANY ? "" : ` with ${keywordChoiceLabel(state.keyword)}`;
    box.append(el("p", "empty", `No ${VIEWS[state.view].noun}${where}${withKw}.`));
  } else {
    for (const tierGroup of tiers) box.append(renderTierGroup(tierGroup));
  }
  return box;
}

// Row tints in the List layout (.block-0 to .block-3 in style.css).
const BLOCK_COLORS = 4;

// List layout: one box per tier, one row per card:
// tribe badge | name + chips | tribe | stats.
function renderListTier({ tier, cards }) {
  const box = el("section", "result-box");
  const heading = el("h2", null, `${tierLabel(tier)} `);
  heading.append(el("span", "count", `(${cards.length})`));

  // Cards arrive sorted by tribe, so a change of tribe starts a new block. Each
  // block takes the next colour, going back to the first after the last (%), so
  // neighbouring blocks always differ. A colour doesn't stand for a tribe.
  let block = -1;
  let blockTribe = null;

  const list = el("ul", "rows");
  for (const card of cards) {
    if (listTribe(card) !== blockTribe) {
      blockTribe = listTribe(card);
      block += 1;
    }
    const button = cardButton(card, `card card-row block-${block % BLOCK_COLORS}`);
    const badges = el("span", "row-badges"); // one per tribe, so two for dual-tribe
    badges.ariaHidden = "true"; // screen readers get the full tribe name instead
    badges.append(...tribesOf(card).map((t) => el("span", "tribe-badge", tribeAbbr(t))));
    const main = el("span", "row-main");
    main.append(el("span", "card-name", card.name), ...keywordChips(card));
    button.append(
      badges,
      main,
      el("span", "row-tribe", tribeText(card)),
      el("span", "card-stats", statsOf(card))
    );
    const item = el("li");
    item.append(button);
    list.append(item);
  }

  box.append(heading, list);
  return box;
}

// The boxes for the current layout, ready to put on the page.
function renderResults() {
  if (state.layout === "list") return buildList().map(renderListTier);
  // With Tribe = Any, empty sections are dropped (the extras view has many).
  // A tribe you picked still shows its "No minions at tier N." message.
  let sections = buildView();
  if (state.tribe === ANY) sections = sections.filter((s) => s.count > 0);
  return sections.map(renderTribeSection);
}

function render() {
  const boxes = renderResults();
  if (boxes.length > 0) {
    cardPane.replaceChildren(...boxes);
  } else {
    showStatus(`No ${VIEWS[state.view].noun} match these filters.`);
  }
  cardPane.scrollTop = 0;
  markOpenCard();
  updateKeywordCounts();
}

// ---------------------------------------------------------------------------
// Card detail pop-out
//
// index.html has one <div id="card-detail" popover="manual">. The popover API
// puts it above everything (the "top layer") and centres it. "manual" means we
// decide when it closes, which gives exact toggle behaviour:
//   - click a card            -> show that card's text
//   - click the same card     -> close
//   - click a different card  -> switch to that card
//   - click anywhere else     -> close   (Esc closes too)
// ---------------------------------------------------------------------------

const detail = document.getElementById("card-detail");
const detailTitle = document.getElementById("card-detail-title");
const detailNote = document.getElementById("card-detail-note");
const detailText = document.getElementById("card-detail-text");
let openCardId = null;

// How the script found an extra card, in words. Pool minions have no entry.
const FOUND_VIA_TEXT = {
  pool:   () => "Tavern spell in the current pool.",
  linked: (from) => `Linked from ${from} (battlegroundsRelatedCard).`,
  id:     (from) => `Its id extends ${from}'s id.`,
  text:   (from) => `Named in ${from}'s text.`,
  group:  (from) => `Matches a group named in ${from}'s text.`,
};

// Turn a card's text into DOM nodes, keeping its bold. The data uses <b>, <i>,
// a "[x]" layout marker and non-breaking spaces; only <b> matters here. (Line
// breaks are just card layout; the browser shows them as spaces.)
// Splitting on the <b> and </b> tags leaves the bold parts at odd positions.
// Building nodes, rather than setting innerHTML, means downloaded data is never
// run as HTML.
function cardTextNodes(card) {
  const text = (card.text ?? "").replace(/\[x\]|<\/?i>/g, "").replaceAll("\u00a0", " ");
  if (!text) return ["No card text."];
  return text.split(/<\/?b>/).map((part, i) => (i % 2 === 1 ? el("b", null, part) : part));
}

function openDetail(cardId) {
  const card = state.cardsById.get(cardId);
  detailTitle.textContent = `${card.name} : ${tribeText(card)} : ${statsOf(card)}`;
  const found = state.foundVia[cardId];
  detailNote.hidden = !found;
  if (found) detailNote.textContent = FOUND_VIA_TEXT[found.via](found.from);
  detailText.replaceChildren(...cardTextNodes(card));
  detail.scrollTop = 0;
  if (!detail.matches(":popover-open")) detail.showPopover();
  openCardId = cardId;
  markOpenCard();
}

function closeDetail() {
  if (detail.matches(":popover-open")) detail.hidePopover();
  openCardId = null;
  markOpenCard();
}

// Highlight the open card's tile(s). Dual-tribe minions have two tiles.
function markOpenCard() {
  for (const button of cardPane.querySelectorAll(".card")) {
    button.classList.toggle("is-open", button.dataset.cardId === openCardId);
  }
}

// One listener for the whole page ("event delegation"), so it keeps working
// after render() replaces all the card buttons.
document.addEventListener("click", (event) => {
  const button = event.target.closest(".card");
  if (button) {
    const id = button.dataset.cardId;
    if (id === openCardId) closeDetail();
    else openDetail(id);
  } else if (!detail.contains(event.target)) {
    closeDetail();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeDetail();
});

// ---------------------------------------------------------------------------
// Controls: one generic radio-group builder used by both side panes
// ---------------------------------------------------------------------------

// `label` is either plain text or a ready-made element (the keyword options
// pass a chip plus a count).
function renderRadioGroup(fieldset, name, options, current, onChange) {
  for (const { value, label } of options) {
    const option = el("label", "option");
    const radio = el("input");
    radio.type = "radio";
    radio.name = name;
    radio.value = String(value);
    radio.checked = value === current;
    radio.addEventListener("change", () => onChange(value));
    option.append(radio, typeof label === "string" ? el("span", null, label) : label);
    fieldset.append(option);
  }
}

// Keyword filter (left pane): "All", then one heading per group, coloured like
// that group's chips (so the headings double as the colour legend), with the
// group's keywords A–Z under it. The headings are options too: picking one shows
// minions with any keyword in that group. This is only the picker's order; chips
// on card tiles keep the KEYWORDS order.
const keywordCountEls = new Map(); // choice (label or group) -> its "(n)" span, refreshed by render()

// An option's visible content: the text (styled by `className`) plus an empty
// count span, remembered in keywordCountEls so render() can fill it in.
function keywordOptionContent(choice, className, text) {
  const count = el("span", "count");
  keywordCountEls.set(choice, count);
  const content = el("span");
  content.append(el("span", className, text), " ", count);
  return content;
}

function renderKeywordPicker() {
  const fieldset = document.getElementById("keyword-picker");
  const onChange = (value) => { state.keyword = value; render(); };

  renderRadioGroup(fieldset, "keyword", [{ value: ANY, label: "All" }], state.keyword, onChange);

  for (const { group, label } of KEYWORD_GROUPS) {
    const heading = {
      value: group,
      label: keywordOptionContent(group, `kw-group-title kw-${group}`, label),
    };
    const keywords = KEYWORDS
      .filter((kw) => kw.group === group)
      .sort((a, b) => a.label.localeCompare(b.label))
      .map((kw) => ({
        value: kw.label,
        label: keywordOptionContent(kw.label, `kw kw-${group}`, kw.label),
      }));

    // All in one radio group ("keyword"), so exactly one item is ever selected.
    renderRadioGroup(fieldset, "keyword", [heading, ...keywords], state.keyword, onChange);
  }
}

// Each option's count = how many minions you'd see if you picked it, given the
// current tier and tribe. A dual-tribe minion counts once, even though it shows
// in two tribe sections. Counts ignore the keyword choice itself; otherwise
// every other keyword would read 0.
function updateKeywordCounts() {
  const pool = state.cards.filter((card) => matchesTier(card) && matchesTribe(card));
  for (const [choice, countEl] of keywordCountEls) {
    countEl.textContent = `(${pool.filter((card) => hasKeyword(card, choice)).length})`;
  }
}

// Remove a fieldset's options (keeping its <legend>), so it can be rebuilt.
function clearOptions(fieldset) {
  for (const option of fieldset.querySelectorAll(".option")) option.remove();
  return fieldset;
}

// Tier and tribe options depend on the view's cards, so they're rebuilt on each view switch.
function renderControls() {
  renderRadioGroup(
    clearOptions(document.getElementById("tier-picker")),
    "tier",
    [{ value: "all", label: "All" }, ...state.tiers.map((t) => ({ value: t, label: tierLabel(t) }))],
    state.tier,
    (value) => { state.tier = value; render(); }
  );

  renderRadioGroup(
    clearOptions(document.getElementById("tribe-picker")),
    "tribe",
    [{ value: ANY, label: "Any" }, ...state.tribes.map((t) => ({ value: t, label: tribeLabel(t) }))],
    state.tribe,
    (value) => { state.tribe = value; render(); }
  );
}

// ---------------------------------------------------------------------------
// Startup
// ---------------------------------------------------------------------------

function showStatus(message) {
  cardPane.replaceChildren(el("p", "status", message));
}

let fetchedDate = "unknown date"; // shown under the filters, set by init()

// Switch to another list of cards. A tier or tribe choice is kept if the new
// view has it, otherwise reset to All / Any. The keyword choice always carries over.
function setView(view) {
  state.view = view;
  state.cards = VIEWS[view].cards;
  state.tribes = collectTribes(state.cards);
  state.tiers = [...new Set(state.cards.map(tierOf))].sort(byTierRank);
  if (!state.tiers.includes(state.tier)) state.tier = "all";
  if (!state.tribes.includes(state.tribe)) state.tribe = ANY;

  document.getElementById("meta").textContent =
    `${state.cards.length} ${VIEWS[view].noun} · data from ${fetchedDate}`;
  renderControls();
  render();
}

function init() {
  const data = window.QUICK_TRACK_DATA;
  if (!data) {
    showStatus("No card data found. Run `python scripts/fetch_cards.py` to create data/bg-cards.js.");
    return;
  }

  VIEWS.pool.cards = data.cards;
  VIEWS.extras.cards = data.extras ?? []; // older data files have no extras
  state.foundVia = data.extraFoundVia ?? {};

  // Lookups over both views at once (card ids are unique across them).
  const allCards = [...VIEWS.pool.cards, ...VIEWS.extras.cards];
  state.cardsById = new Map(allCards.map((card) => [card.id, card]));
  state.keywordsById = new Map(allCards.map((card) => [card.id, keywordsOf(card)]));
  if (data.meta.fetchedAt) fetchedDate = data.meta.fetchedAt.slice(0, 10);

  renderRadioGroup(
    document.getElementById("view-picker"),
    "view",
    Object.entries(VIEWS).map(([value, { label }]) => ({ value, label })),
    state.view,
    setView
  );
  renderRadioGroup(
    document.getElementById("layout-picker"),
    "layout",
    Object.entries(LAYOUTS).map(([value, { label }]) => ({ value, label })),
    state.layout,
    (value) => { state.layout = value; render(); }
  );
  renderKeywordPicker();
  setView(state.view);
}

init();
