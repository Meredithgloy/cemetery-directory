const colors = {
  occupied: "status-occupied",
  partial: "status-partial",
  vacant: "status-vacant",
  closed: "status-closed",
  military: "status-military",
  goldStar: "status-gold-star",
};

const byId = (id) => document.getElementById(id);
const svgNs = "http://www.w3.org/2000/svg";
let plots = [];
let sectionGroups = new Map();
let selectedSection = null;
let typeFilter = "";
let statusFilter = "";
let directoryQuery = "";

function normalize(value) {
  return String(value || "").trim().toLowerCase();
}

function plotNumber(plot) {
  return `${plot.section}-${plot.subSection}`;
}

function affiliation(plot) {
  const text = normalize(`${plot.status} ${plot.notes}`);
  if (text.includes("gold star mother")) return "gold-star";
  if (text.includes("military affiliation") || /\b(us army|u\.s\. army|u\.s\. navy|us navy|us army air force|u\.s\. army air force|wwii|wwi|veteran|sgt|pfc|cpl|tec 3|t sgt|pvt)\b/.test(text)) {
    return "veteran";
  }
  return "";
}

function affiliationLabel(kind) {
  return kind === "gold-star" ? "Gold Star Mother" : kind === "veteran" ? "Military Veteran" : "";
}

function addBadge(parent, kind) {
  const label = affiliationLabel(kind);
  if (!label) return;
  const badge = document.createElement("span");
  badge.className = `badge ${kind}`;
  badge.textContent = label;
  parent.append(badge);
}

function statusText(plot) {
  return plot.status || "Status not recorded";
}

function makeLink(value, label) {
  const text = String(value || "").trim();
  if (!text) return null;
  const link = document.createElement("a");
  try {
    const url = new URL(text, window.location.href);
    if (!["http:", "https:"].includes(url.protocol)) throw new Error("Unsupported URL");
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = label;
    return link;
  } catch {
    const span = document.createElement("span");
    span.textContent = text;
    return span;
  }
}

function sectionStatus(group) {
  const types = group.map((plot) => normalize(plot.status));
  if (group.some((plot) => affiliation(plot) === "gold-star")) return colors.goldStar;
  if (group.some((plot) => affiliation(plot) === "veteran")) return colors.military;
  if (types.length && types.every((status) => status.includes("closed"))) return colors.closed;
  const occupied = types.some((status) => status.includes("occupied") || status.includes("reserved"));
  const vacant = types.some((status) => status.includes("vacant") || status.includes("open"));
  if (occupied && vacant) return colors.partial;
  if (occupied) return colors.occupied;
  if (types.every((status) => status.includes("vacant") || status.includes("open"))) return colors.vacant;
  return colors.closed;
}

function sectionSummary(group) {
  const occupied = group.filter((plot) => normalize(plot.status).includes("occupied")).length;
  const vacant = group.filter((plot) => normalize(plot.status).includes("vacant")).length;
  const reserved = group.filter((plot) => normalize(plot.status).includes("reserved")).length;
  const military = group.filter((plot) => affiliation(plot) === "veteran").length;
  const goldStar = group.filter((plot) => affiliation(plot) === "gold-star").length;
  return `${group.length} plots · ${occupied} occupied · ${vacant} vacant · ${reserved} reserved · ${military} veterans · ${goldStar} Gold Star Mothers`;
}

function makeElement(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined && text !== "") element.textContent = text;
  if (className) element.className = className;
  return element;
}

function renderSectionDetails(section, group) {
  const card = byId("section-details");
  card.replaceChildren();
  card.append(makeElement("h3", `Section ${section}`));
  card.append(makeElement("p", sectionSummary(group), "muted"));

  for (const plot of group) {
    const detail = makeElement("div", undefined, "plot-detail");
    const heading = makeElement("h4", `${plotNumber(plot)} · ${plot.name || "Name not recorded"}`);
    detail.append(heading);
    const status = makeElement("p", statusText(plot));
    addBadge(status, affiliation(plot));
    detail.append(status);
    const dates = [plot.birthDate && `Born: ${plot.birthDate}`, plot.deathDate && `Died: ${plot.deathDate}`]
      .filter(Boolean).join(" · ");
    if (dates) detail.append(makeElement("p", dates));
    if (plot.notes) detail.append(makeElement("p", `Notes: ${plot.notes}`));
    const links = makeElement("p");
    for (const [value, label] of [[plot.tombstone, "Tombstone"], [plot.obituary, "Obituary"]]) {
      const link = makeLink(value, label);
      if (link) {
        if (links.childNodes.length) links.append(" · ");
        links.append(link);
      }
    }
    if (links.childNodes.length) detail.append(links);
    card.append(detail);
  }
}

function createSectionMap(data) {
  const svg = byId("cemetery-map");
  const ground = document.createElementNS(svgNs, "rect");
  ground.setAttribute("class", "map-ground");
  ground.setAttribute("x", "1");
  ground.setAttribute("y", "1");
  ground.setAttribute("width", "167");
  ground.setAttribute("height", "215");
  ground.setAttribute("rx", "2");
  svg.append(ground);

  const centerPath = document.createElementNS(svgNs, "rect");
  centerPath.setAttribute("class", "map-path");
  centerPath.setAttribute("x", "79");
  centerPath.setAttribute("y", "2");
  centerPath.setAttribute("width", "9");
  centerPath.setAttribute("height", "213");
  svg.append(centerPath);
  const pathLabel = document.createElementNS(svgNs, "text");
  pathLabel.setAttribute("class", "map-path-label");
  pathLabel.setAttribute("x", "83.5");
  pathLabel.setAttribute("y", "108");
  pathLabel.setAttribute("transform", "rotate(-90 83.5 108)");
  pathLabel.setAttribute("text-anchor", "middle");
  pathLabel.textContent = "9 ft CENTER ALLEY";
  svg.append(pathLabel);

  for (const [section, position] of Object.entries(data.sectionPositions)) {
    const group = sectionGroups.get(section) || [];
    const tile = document.createElementNS(svgNs, "g");
    tile.setAttribute("class", `section-tile ${sectionStatus(group)}`);
    tile.setAttribute("data-section", section);
    tile.setAttribute("tabindex", "0");
    tile.setAttribute("role", "button");
    tile.setAttribute("aria-label", `Section ${section}: ${sectionSummary(group)}`);
    const rect = document.createElementNS(svgNs, "rect");
    rect.setAttribute("x", Math.max(1, Math.min(157, Number(position.x) - 4.5)));
    rect.setAttribute("y", Math.max(2, Math.min(207, Number(position.y) - 3)));
    rect.setAttribute("width", "11");
    rect.setAttribute("height", "7");
    rect.setAttribute("rx", "1");
    const label = document.createElementNS(svgNs, "text");
    label.setAttribute("x", String(Math.max(1, Math.min(157, Number(position.x) - 4.5)) + 5.5));
    label.setAttribute("y", String(Math.max(2, Math.min(207, Number(position.y) - 3)) + 4.6));
    label.textContent = section;
    tile.append(rect, label);
    const title = document.createElementNS(svgNs, "title");
    title.textContent = `Section ${section} — ${sectionSummary(group)}. Select to view details.`;
    tile.append(title);

    const activate = () => {
      if (selectedSection) {
        const previous = svg.querySelector(`[data-section="${CSS.escape(selectedSection)}"]`);
        previous?.classList.remove("is-selected");
      }
      selectedSection = section;
      tile.classList.add("is-selected");
      renderSectionDetails(section, group);
    };
    tile.addEventListener("mouseenter", () => renderSectionDetails(section, group));
    tile.addEventListener("focus", () => renderSectionDetails(section, group));
    tile.addEventListener("click", activate);
    tile.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        activate();
      }
    });
    svg.append(tile);
  }

  byId("map-search").addEventListener("input", (event) => {
    const query = normalize(event.target.value);
    let firstMatch = null;
    for (const tile of svg.querySelectorAll(".section-tile")) {
      const group = sectionGroups.get(tile.dataset.section) || [];
      const matches = !query || tile.dataset.section.includes(query)
        || group.some((plot) => `${plotNumber(plot)} ${plot.name} ${plot.status} ${plot.notes}`.toLowerCase().includes(query));
      tile.style.opacity = matches ? "1" : ".18";
      if (matches && query && !firstMatch) firstMatch = tile;
    }
    if (firstMatch && query) {
      const section = firstMatch.dataset.section;
      renderSectionDetails(section, sectionGroups.get(section) || []);
    }
  });
}

function appendTableCell(row, text, className) {
  const cell = document.createElement("td");
  if (className) cell.className = className;
  cell.textContent = text || "";
  row.append(cell);
  return cell;
}

function visiblePlots() {
  return plots.filter((plot) => {
    const kind = affiliation(plot);
    if (typeFilter && kind !== typeFilter) return false;
    if (statusFilter && plot.status !== statusFilter) return false;
    if (directoryQuery) {
      const all = Object.values(plot).join(" ").toLowerCase();
      if (!all.includes(directoryQuery)) return false;
    }
    return true;
  });
}

function renderDirectory() {
  const rows = byId("directory-rows");
  const visible = visiblePlots();
  rows.replaceChildren();
  for (const plot of visible) {
    const row = document.createElement("tr");
    appendTableCell(row, plotNumber(plot));
    const status = appendTableCell(row, statusText(plot));
    addBadge(status, affiliation(plot));
    appendTableCell(row, plot.name, "name-cell");
    appendTableCell(row, plot.birthDate);
    appendTableCell(row, plot.deathDate);
    appendTableCell(row, plot.notes, "notes-cell");
    appendTableCell(row, plot.key);
    const links = appendTableCell(row, "", "links-cell");
    const tombstone = makeLink(plot.tombstone, "Tombstone");
    const obituary = makeLink(plot.obituary, "Obituary");
    if (tombstone) links.append(tombstone);
    if (obituary) links.append(obituary);
    byId("directory-rows").append(row);
  }
  byId("record-count").textContent = `Showing ${visible.length.toLocaleString()} of ${plots.length.toLocaleString()} plot records.`;
  byId("no-results").hidden = visible.length > 0;
}

function setupFilters() {
  const statuses = [...new Set(plots.map((plot) => plot.status).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  for (const status of statuses) {
    const option = document.createElement("option");
    option.value = status;
    option.textContent = status;
    byId("status-filter").append(option);
  }
  byId("directory-search").addEventListener("input", (event) => {
    directoryQuery = normalize(event.target.value);
    renderDirectory();
  });
  byId("type-filter").addEventListener("change", (event) => {
    typeFilter = event.target.value;
    renderDirectory();
  });
  byId("status-filter").addEventListener("change", (event) => {
    statusFilter = event.target.value;
    renderDirectory();
  });
}

function setupTabs() {
  const tabs = [byId("map-tab"), byId("directory-tab")];
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      for (const candidate of tabs) {
        const active = candidate === tab;
        candidate.classList.toggle("is-active", active);
        candidate.setAttribute("aria-selected", String(active));
        byId(candidate.getAttribute("aria-controls")).hidden = !active;
      }
    });
  }
}

async function start() {
  try {
    const response = await fetch("data/plots.json");
    if (!response.ok) throw new Error(`Unable to load directory data (${response.status}).`);
    const data = await response.json();
    plots = data.plots;
    for (const plot of plots) {
      if (!sectionGroups.has(plot.section)) sectionGroups.set(plot.section, []);
      sectionGroups.get(plot.section).push(plot);
    }
    createSectionMap(data);
    setupFilters();
    renderDirectory();
    setupTabs();
  } catch (error) {
    byId("load-error").textContent = `The directory could not be loaded: ${error.message}`;
    byId("load-error").hidden = false;
  }
}

start();
