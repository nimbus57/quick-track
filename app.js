// Quick Track - Hearthstone Battlegrounds card browser
// Plain JavaScript, no framework, no build step.
"use strict";

const DATA_URL = "data/bg-cards.json";

// ---------------------------------------------------------------------------
// Groupings
//
// A grouping turns the flat card list into sections: [{ label, cards }].
// render() draws any list of sections as boxes, so a new view (by tribe,
// by keyword, ...) is just a new entry in this object. The radio buttons in
// the right pane are generated from it too.
// ---------------------------------------------------------------------------

const byName = (a, b) => a.name.localeCompare(b.name);

const GROUPINGS = {
  tier: {
    label: "By tier",
    group(cards) {
      const tiers = new Map(); // tier number -> cards
      for (const card of cards) {
        if (!tiers.has(card.techLevel)) tiers.set(card.techLevel, []);
        tiers.get(card.techLevel).push(card);
      }
      return [...tiers.keys()]
        .sort((a, b) => a - b)
        .map((tier) => ({ label: `Tier ${tier}`, cards: tiers.get(tier).sort(byName) }));
    },
  },
};

const DEFAULT_GROUPING = "tier";

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const state = {
  cards: [],
  grouping: DEFAULT_GROUPING,
};

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

const cardPane = document.getElementById("card-pane");

function renderCard(card) {
  const item = document.createElement("li");
  item.className = "card";

  const name = document.createElement("span");
  name.className = "card-name";
  name.textContent = card.name;
  item.append(name);
  return item;
}

function renderSection(section) {
  const box = document.createElement("section");
  box.className = "group";

  const heading = document.createElement("h2");
  heading.textContent = section.label;
  const count = document.createElement("span");
  count.className = "count";
  count.textContent = section.cards.length;
  heading.append(" ", count);

  const list = document.createElement("ul");
  list.className = "cards";
  for (const card of section.cards) list.append(renderCard(card));

  box.append(heading, list);
  return box;
}

function render() {
  const grouping = GROUPINGS[state.grouping];
  const sections = grouping.group(state.cards);
  cardPane.replaceChildren(...sections.map(renderSection));
  cardPane.scrollTop = 0;
}

function renderGroupingPicker() {
  const picker = document.getElementById("grouping-picker");
  // One view needs no choice; the picker appears once a second grouping exists.
  if (Object.keys(GROUPINGS).length < 2) {
    picker.hidden = true;
    return;
  }
  for (const [key, grouping] of Object.entries(GROUPINGS)) {
    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "grouping";
    radio.value = key;
    radio.checked = key === state.grouping;
    radio.addEventListener("change", () => {
      state.grouping = key;
      render();
    });
    label.append(radio, " ", grouping.label);
    picker.append(label);
  }
}

function showStatus(message) {
  const p = document.createElement("p");
  p.className = "status";
  p.textContent = message;
  cardPane.replaceChildren(p);
}

// ---------------------------------------------------------------------------
// Startup
// ---------------------------------------------------------------------------

async function init() {
  renderGroupingPicker();

  if (location.protocol === "file:") {
    showStatus(
      "Browsers block loading data from a page opened as a file. " +
      "Run `python -m http.server` in the project folder and open http://localhost:8000"
    );
    return;
  }

  let data;
  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    data = await response.json();
  } catch (err) {
    showStatus(
      `Could not load ${DATA_URL} (${err.message}). ` +
      "Run `python scripts/fetch_cards.py` first to create it."
    );
    return;
  }

  state.cards = data.cards;
  const fetched = data.meta.fetchedAt ? data.meta.fetchedAt.slice(0, 10) : "unknown date";
  document.getElementById("meta").textContent =
    `${data.meta.count} minions · data from ${fetched}`;
  render();
}

init();
