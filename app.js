// Quick Track - Hearthstone Battlegrounds card browser
// Plain JavaScript, no framework, no build step.
//
// Flow:  cards -> pick tribe sections -> filter by tier and keyword -> group by tier -> render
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

// Display names where the data's key isn't what the game shows.
const TRIBE_LABELS = {
  MECHANICAL: "Mech",
  ALL: "All-type",
  NONE: "No tribe",
};

function tribeLabel(key) {
  return TRIBE_LABELS[key] ?? key.charAt(0) + key.slice(1).toLowerCase();
}

// Every tribe a card belongs to. Dual-tribe minions return two keys,
// so they appear in both tribe sections.
function tribesOf(card) {
  const races = card.races ?? (card.race ? [card.race] : []);
  return races.length > 0 ? races : [NONE];
}

// All tribe keys in the data: real tribes A-Z, then All-type, then No tribe.
function collectTribes(cards) {
  const found = new Set(cards.flatMap(tribesOf));
  const special = [ALL_TYPE, NONE].filter((key) => found.has(key));
  const normal = [...found].filter((key) => !special.includes(key)).sort();
  return [...normal, ...special];
}

// Which tribe sections to show for the current tribe choice.
function sectionTribes() {
  if (state.tribe === ANY) return state.tribes;
  if (state.tribe === ALL_TYPE || state.tribe === NONE) return [state.tribe];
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

const state = {
  cards: [],
  tribes: [],     // every tribe key in the data
  tiers: [],      // every tier number in the data
  tier: "all",    // "all" or a tier number
  tribe: ANY,     // ANY or a tribe key
  keyword: ANY,   // ANY, a keyword label ("Taunt") or a keyword group ("combat")
  cardsById: new Map(),    // card id -> full card object, for the detail pop-out
  keywordsById: new Map(), // card id -> [keyword], worked out once at startup
};

// ---------------------------------------------------------------------------
// Building the view: [{ tribe, tiers: [{ tier, cards }] }]
// ---------------------------------------------------------------------------

const byName = (a, b) => a.name.localeCompare(b.name);

// One small test per filter, shared by buildView() and the keyword counts.
function matchesTier(card) {
  return state.tier === "all" || card.techLevel === state.tier;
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

function buildView() {
  return sectionTribes().map((tribe) => {
    const cards = state.cards.filter(
      (card) =>
        tribesOf(card).includes(tribe) && matchesTier(card) && hasKeyword(card, state.keyword)
    );

    const byTier = new Map(); // tier number -> cards
    for (const card of cards) {
      if (!byTier.has(card.techLevel)) byTier.set(card.techLevel, []);
      byTier.get(card.techLevel).push(card);
    }

    const tiers = [...byTier.keys()]
      .sort((a, b) => a - b)
      .map((tier) => ({ tier, cards: byTier.get(tier).sort(byName) }));

    return { tribe, count: cards.length, tiers };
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

function renderTierGroup({ tier, cards }) {
  const group = el("div", "tier-group");
  const heading = el("h3", null, `Tier ${tier} `);
  heading.append(el("span", "count", `(${cards.length})`));

  const list = el("ul", "cards");
  for (const card of cards) {
    // A <button> rather than a clickable <li>: works with keyboard (Tab/Enter) for free.
    const button = el("button", "card");
    button.type = "button";
    button.dataset.cardId = card.id; // looked up in state.cardsById on click

    // Top line: name on the left, attack/health on the right ("2/4").
    const top = el("span", "card-top");
    top.append(
      el("span", "card-name", card.name),
      el("span", "card-stats", `${card.attack ?? "?"}/${card.health ?? "?"}`)
    );
    button.append(top);

    // Keyword chips underneath, if the card has any.
    const keywords = state.keywordsById.get(card.id);
    if (keywords.length > 0) {
      const chips = el("span", "card-keywords");
      for (const kw of keywords) chips.append(el("span", `kw kw-${kw.group}`, kw.label));
      button.append(chips);
    }

    const item = el("li");
    item.append(button);
    list.append(item);
  }

  group.append(heading, list);
  return group;
}

function renderTribeSection({ tribe, count, tiers }) {
  const box = el("section", "tribe-group");
  const heading = el("h2", null, `${tribeLabel(tribe)} `);
  heading.append(el("span", "count", `(${count})`));
  box.append(heading);

  if (tiers.length === 0) {
    // e.g. "No minions.", "No minions at tier 3.", "No minions at tier 3 with Taunt."
    const where = state.tier === "all" ? "" : ` at tier ${state.tier}`;
    const withKw = state.keyword === ANY ? "" : ` with ${keywordChoiceLabel(state.keyword)}`;
    box.append(el("p", "empty", `No minions${where}${withKw}.`));
  } else {
    for (const tierGroup of tiers) box.append(renderTierGroup(tierGroup));
  }
  return box;
}

function render() {
  cardPane.replaceChildren(...buildView().map(renderTribeSection));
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
//   - click a card            -> show that card's data
//   - click the same card     -> close
//   - click a different card  -> switch to that card
//   - click anywhere else     -> close   (Esc closes too)
// ---------------------------------------------------------------------------

const detail = document.getElementById("card-detail");
const detailTitle = document.getElementById("card-detail-title");
const detailJson = document.getElementById("card-detail-json");
let openCardId = null;

function openDetail(cardId) {
  const card = state.cardsById.get(cardId);
  detailTitle.textContent = card.name;
  detailJson.textContent = JSON.stringify(card, null, 2); // the raw object, as-is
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
  const tribes = sectionTribes();
  const pool = state.cards.filter(
    (card) => matchesTier(card) && tribesOf(card).some((t) => tribes.includes(t))
  );
  for (const [choice, countEl] of keywordCountEls) {
    countEl.textContent = `(${pool.filter((card) => hasKeyword(card, choice)).length})`;
  }
}

function renderControls() {
  renderRadioGroup(
    document.getElementById("tier-picker"),
    "tier",
    [{ value: "all", label: "All" }, ...state.tiers.map((t) => ({ value: t, label: `Tier ${t}` }))],
    state.tier,
    (value) => { state.tier = value; render(); }
  );

  renderRadioGroup(
    document.getElementById("tribe-picker"),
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

function init() {
  const data = window.QUICK_TRACK_DATA;
  if (!data) {
    showStatus("No card data found. Run `python scripts/fetch_cards.py` to create data/bg-cards.js.");
    return;
  }

  state.cards = data.cards;
  state.cardsById = new Map(state.cards.map((card) => [card.id, card]));
  state.keywordsById = new Map(state.cards.map((card) => [card.id, keywordsOf(card)]));
  state.tribes = collectTribes(state.cards);
  state.tiers = [...new Set(state.cards.map((c) => c.techLevel))].sort((a, b) => a - b);

  const fetched = data.meta.fetchedAt ? data.meta.fetchedAt.slice(0, 10) : "unknown date";
  document.getElementById("meta").textContent = `${data.meta.count} minions · data from ${fetched}`;

  renderControls();
  renderKeywordPicker();
  render();
}

init();
