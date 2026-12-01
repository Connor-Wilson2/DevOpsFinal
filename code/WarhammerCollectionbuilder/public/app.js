const listsView = document.querySelector("#lists-view");
const detailView = document.querySelector("#detail-view");
const listGrid = document.querySelector("#list-grid");
const emptyLists = document.querySelector("#empty-lists");
const unitList = document.querySelector("#unit-list");
const emptyUnits = document.querySelector("#empty-units");
const statusMessage = document.querySelector("#status-message");
const createListDialog = document.querySelector("#create-list-dialog");
const addUnitDialog = document.querySelector("#add-unit-dialog");
const createListForm = document.querySelector("#create-list-form");
const addUnitForm = document.querySelector("#add-unit-form");
const factionSelect = document.querySelector("#faction-select");
const subFactionSelect = document.querySelector("#subfaction-select");
const customFactionLabel = document.querySelector("#custom-faction-label");
const customFactionInput = createListForm.elements.customFaction;
const customSubFactionLabel = document.querySelector("#custom-subfaction-label");
const customSubFactionInput = createListForm.elements.customSubFaction;
const unitTypeSelect = addUnitForm.elements.unitType;
const customUnitTypeLabel = document.querySelector("#custom-unit-type-label");
const customUnitTypeInput = addUnitForm.elements.customUnitType;

let factionLists = [];
let activeListId = null;

const otherOptionValue = "__other__";
const subFactionsByFaction = {
  "Space Marines": [
    "Ultramarines",
    "Dark Angels",
    "Space Wolves",
    "Blood Angels",
    "White Scars",
    "Salamanders",
    "Iron Hands",
    "Imperial Fists",
  ],
  "Imperial Army": [
    "Imperial Guard",
    "The Emperor's Guard",
    "Sisters of Battle",
    "Imperial Agents",
  ],
  Chaos: [
    "Daemons",
    "Chaos Undivided",
    "Fallen Children",
    "Death Guard",
    "Thousand Sons",
    "World Eaters",
  ],
  Aliens: [
    "Orks",
    "Dwarfs",
    "Necrons",
    "Tyranids",
    "Genestealer Cults",
    "Eldar",
    "Dark Eldar",
    "T'au",
  ],
};

async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (response.status === 204) {
    return null;
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error || "The request could not be completed.");
  }
  return result;
}

function showError(error) {
  statusMessage.textContent = error.message;
  statusMessage.hidden = false;
}

function clearError() {
  statusMessage.textContent = "";
  statusMessage.hidden = true;
}

function updateCustomField(select, label, input) {
  const isOtherSelected = select.value === otherOptionValue;
  label.hidden = !isOtherSelected;
  input.disabled = !isOtherSelected;
  input.required = isOtherSelected;
  if (!isOtherSelected) {
    input.value = "";
  }
}

function updateSubFactionOptions() {
  const subFactions = subFactionsByFaction[factionSelect.value] || [];
  subFactionSelect.replaceChildren(
    new Option("Choose a subfaction", ""),
    ...subFactions.map((subFaction) => new Option(subFaction, subFaction)),
    new Option("Other", otherOptionValue),
  );
  subFactionSelect.disabled = !factionSelect.value;
  updateCustomField(subFactionSelect, customSubFactionLabel, customSubFactionInput);
}

factionSelect.addEventListener("change", () => {
  updateSubFactionOptions();
  updateCustomField(factionSelect, customFactionLabel, customFactionInput);
});

subFactionSelect.addEventListener("change", () => {
  updateCustomField(subFactionSelect, customSubFactionLabel, customSubFactionInput);
});

unitTypeSelect.addEventListener("change", () => {
  updateCustomField(unitTypeSelect, customUnitTypeLabel, customUnitTypeInput);
});

function button(label, action, className) {
  const element = document.createElement("button");
  element.type = "button";
  element.className = className;
  element.dataset.action = action;
  element.textContent = label;
  return element;
}

function renderLists() {
  listGrid.replaceChildren();

  for (const list of factionLists) {
    const card = document.createElement("article");
    card.className = "collection-card";

    const cardTop = document.createElement("div");
    cardTop.className = "card-topline";
    const factionLabel = document.createElement("span");
    factionLabel.className = "card-faction";
    factionLabel.textContent = list.faction;
    const date = document.createElement("time");
    date.dateTime = list.dateCreated;
    date.textContent = list.dateCreated;
    cardTop.append(factionLabel, date);

    const title = document.createElement("h3");
    title.textContent = list.title;
    const subFaction = document.createElement("p");
    subFaction.className = "card-subfaction";
    subFaction.textContent = list.subFaction;

    const cardBottom = document.createElement("div");
    cardBottom.className = "card-bottom";
    const unitSummary = document.createElement("span");
    unitSummary.textContent = `${list.units.length} ${list.units.length === 1 ? "unit" : "units"}`;
    const actions = document.createElement("div");
    actions.className = "card-actions";
    actions.append(
      button("Delete", "delete-list", "text-button"),
      button("Open list", "open-list", "button button-small"),
    );
    card.dataset.listId = list.id;
    cardBottom.append(unitSummary, actions);
    card.append(cardTop, title, subFaction, cardBottom);
    listGrid.append(card);
  }

  emptyLists.hidden = factionLists.length !== 0;
}

function renderUnits(list) {
  unitList.replaceChildren();

  for (const unit of list.units) {
    const card = document.createElement("article");
    card.className = "unit-card";
    const unitInfo = document.createElement("div");
    unitInfo.className = "unit-info";
    const name = document.createElement("h4");
    name.textContent = unit.name;
    const details = document.createElement("p");
    details.className = "unit-details";
    details.textContent = `${unit.unitType}  ·  ${unit.modelCount} ${unit.modelCount === 1 ? "model" : "models"}`;
    unitInfo.append(name, details);

    if (unit.wargearOptions.length > 0) {
      const wargear = document.createElement("p");
      wargear.className = "unit-wargear";
      wargear.textContent = unit.wargearOptions.join(", ");
      unitInfo.append(wargear);
    }

    const unitActions = document.createElement("div");
    unitActions.className = "unit-actions";
    const points = document.createElement("strong");
    points.className = "unit-points";
    points.textContent = `${unit.pointValue} pts`;
    const deleteButton = button("Remove", "delete-unit", "text-button");
    deleteButton.dataset.unitId = unit.id;
    unitActions.append(points, deleteButton);
    card.append(unitInfo, unitActions);
    unitList.append(card);
  }

  emptyUnits.hidden = list.units.length !== 0;
  document.querySelector("#unit-count").textContent =
    `${list.units.length} ${list.units.length === 1 ? "unit" : "units"}`;
  document.querySelector("#points-total").textContent =
    `${list.units.reduce((total, unit) => total + unit.pointValue, 0)} pts`;
}

function render() {
  renderLists();
  const activeList = factionLists.find((list) => list.id === activeListId);
  if (!activeList) {
    activeListId = null;
    listsView.hidden = false;
    detailView.hidden = true;
    return;
  }

  listsView.hidden = true;
  detailView.hidden = false;
  document.querySelector("#detail-title").textContent = activeList.title;
  document.querySelector("#list-details").textContent =
    `${activeList.faction} / ${activeList.subFaction}  ·  Created ${activeList.dateCreated}`;
  renderUnits(activeList);
}

async function loadLists() {
  clearError();
  try {
    factionLists = await request("/api/lists");
    render();
  } catch (error) {
    showError(error);
  }
}

document.querySelector("#create-list-button").addEventListener("click", () => {
  clearError();
  createListForm.reset();
  updateSubFactionOptions();
  updateCustomField(factionSelect, customFactionLabel, customFactionInput);
  createListDialog.showModal();
});

document.querySelector("#add-unit-button").addEventListener("click", () => {
  clearError();
  addUnitForm.reset();
  updateCustomField(unitTypeSelect, customUnitTypeLabel, customUnitTypeInput);
  addUnitDialog.showModal();
});

for (const closeButton of document.querySelectorAll("[data-close-dialog]")) {
  closeButton.addEventListener("click", () => closeButton.closest("dialog").close());
}

createListForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(createListForm);
  try {
    const list = await request("/api/lists", {
      method: "POST",
      body: JSON.stringify({
        title: formData.get("title"),
        faction: formData.get("faction") === otherOptionValue
          ? formData.get("customFaction")
          : formData.get("faction"),
        subFaction: formData.get("subFaction") === otherOptionValue
          ? formData.get("customSubFaction")
          : formData.get("subFaction"),
      }),
    });
    factionLists.push(list);
    createListDialog.close();
    clearError();
    render();
  } catch (error) {
    showError(error);
  }
});

addUnitForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(addUnitForm);
  const wargearOptions = String(formData.get("wargearOptions"))
    .split(",")
    .map((option) => option.trim())
    .filter(Boolean);

  try {
    const list = await request(`/api/lists/${activeListId}/units`, {
      method: "POST",
      body: JSON.stringify({
        name: formData.get("name"),
        unitType: formData.get("unitType") === otherOptionValue
          ? formData.get("customUnitType")
          : formData.get("unitType"),
        pointValue: Number(formData.get("pointValue")),
        modelCount: Number(formData.get("modelCount")),
        wargearOptions,
      }),
    });
    factionLists = factionLists.map((entry) => entry.id === list.id ? list : entry);
    addUnitDialog.close();
    clearError();
    render();
  } catch (error) {
    showError(error);
  }
});

listGrid.addEventListener("click", async (event) => {
  const actionButton = event.target.closest("button[data-action]");
  const card = actionButton?.closest("[data-list-id]");
  if (!actionButton || !card) {
    return;
  }

  const listId = card.dataset.listId;
  if (actionButton.dataset.action === "open-list") {
    activeListId = listId;
    clearError();
    render();
    return;
  }

  if (actionButton.dataset.action === "delete-list" && window.confirm("Delete this faction list and all its units?")) {
    try {
      await request(`/api/lists/${listId}`, { method: "DELETE" });
      factionLists = factionLists.filter((list) => list.id !== listId);
      clearError();
      render();
    } catch (error) {
      showError(error);
    }
  }
});

unitList.addEventListener("click", async (event) => {
  const deleteButton = event.target.closest('button[data-action="delete-unit"]');
  if (!deleteButton || !window.confirm("Remove this unit from the list?")) {
    return;
  }

  try {
    const list = await request(
      `/api/lists/${activeListId}/units/${deleteButton.dataset.unitId}`,
      { method: "DELETE" },
    );
    factionLists = factionLists.map((entry) => entry.id === list.id ? list : entry);
    clearError();
    render();
  } catch (error) {
    showError(error);
  }
});

document.querySelector("#back-button").addEventListener("click", () => {
  activeListId = null;
  clearError();
  render();
});

loadLists();
