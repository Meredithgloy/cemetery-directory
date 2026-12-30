const colors = {
  occupied: "status-occupied",
  partial: "status-partial",
  vacant: "status-vacant",
  closed: "status-closed",
  veteran: "status-veteran",
  reserved: "status-reserved",
  goldStar: "status-gold-star",
  "gold-star": "status-gold-star",
};

const byId = (id) => document.getElementById(id);
const svgNs = "http://www.w3.org/2000/svg";
const surnameParticles = new Set(["von", "van", "de", "del", "da", "di", "du", "la", "le", "st"]);
const nameSuffixes = new Set(["jr", "sr", "ii", "iii", "iv", "v"]);
let plots = [];
let peoplePlots = [];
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

function nameSortParts(name) {
  const parts = String(name || "").trim().split(/\s+/);
  const last = parts[parts.length - 1].replace(/\.$/, "").toLowerCase();
  const suffix = nameSuffixes.has(last) ? parts.pop() : "";
  let surname = parts.pop() || "";
  while (
    parts.length > 1
    && surnameParticles.has(parts[parts.length - 1].replace(/\.$/, "").toLowerCase())
  ) {
    surname = `${parts.pop()} ${surname}`;
  }
  return [surname, parts.join(" "), suffix];
}

function compareDirectoryNames(a, b) {
  const aParts = directoryNameSortParts(a.name);
  const bParts = directoryNameSortParts(b.name);
  return aParts[0].localeCompare(bParts[0], undefined, { sensitivity: "base" })
    || aParts[1].localeCompare(bParts[1], undefined, { sensitivity: "base" })
    || aParts[2].localeCompare(bParts[2], undefined, { sensitivity: "base" });
}

function displayNameByLastName(name) {
  const [surname, given, suffix] = nameSortParts(name);
  return `${surname}${given ? `, ${given}` : ""}${suffix ? ` ${suffix}` : ""}`;
}

function displayDirectoryName(plot) {
  const originalNames = {
    "26-1": "Engel Baby Twin Sisters",
    "36-7": "Haller Sisters",
    "36-8": "Haller Sisters",
  };
  return originalNames[plotNumber(plot)] === plot.name ? plot.name : displayNameByLastName(plot.name);
}

function directoryNameSortParts(name) {
  const parts = nameSortParts(name);
  if (["Engel Baby Twin Sisters", "Haller Sisters"].includes(name)) {
    return [parts[1], parts[0], parts[2]];
  }
  return parts;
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

function isReserved(plot) {
  return normalize(plot.status).includes("reserved");
}

function mapPlotName(plot) {
  return isReserved(plot) ? "" : plot.name;
}

function mapCategory(plot) {
  const status = normalize(plot.status);
  if (status.includes("closed")) return "closed";
  if (status.includes("partial")) return "partial";
  if (status.includes("vacant") || status === "open") return "vacant";
  if (
    status.includes("occupied")
    || status.includes("reserved")
    || status.includes("military")
    || plot.name
  ) return "occupied";
  return "vacant";
}

function detailCategory(plot) {
  const status = normalize(plot.status);
  if (status.includes("reserved")) return "reserved";
  const kind = affiliation(plot);
  if (kind === "gold-star") return "gold-star";
  if (kind === "veteran") return "veteran";
  return mapCategory(plot);
}

function mapCategoryLabel(category) {
  return {
    occupied: "Occupied",
    partial: "Partially occupied",
    vacant: "Vacant",
    closed: "Closed",
  }[category];
}

function detailCategoryLabel(plot) {
  const category = detailCategory(plot);
  return {
    occupied: "Fully occupied",
    veteran: "Military veteran",
    reserved: "Reserved",
    "gold-star": "Gold Star Mother",
  }[category] || mapCategoryLabel(category);
}

function markerLinks(value) {
  return String(value || "").split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter(Boolean);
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
  const categories = new Set(group.map(mapCategory));
  if (categories.size > 1) return colors.partial;
  const category = categories.values().next().value || "vacant";
  return colors[category] || colors.vacant;
}

function sectionSummary(group) {
  const counts = { occupied: 0, partial: 0, vacant: 0, closed: 0 };
  for (const plot of group) counts[mapCategory(plot)] += 1;
  return Object.entries(counts)
    .filter(([, count]) => count)
    .map(([category, count]) => `${count} ${mapCategoryLabel(category).toLowerCase()}`)
    .join(" · ");
}

function makeElement(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined && text !== "") element.textContent = text;
  if (className) element.className = className;
  return element;
}

function createPlotLayout(section, group, data) {
  const positioned = group.map((plot, index) => ({
    plot,
    position: data.plotPositions[`${plot.section}-${plot.subSection.toLowerCase()}`]
      || { x: index % 4 * 4, y: Math.floor(index / 4) * 8, width: 4, height: 8 },
  }));
  const minX = Math.min(...positioned.map(({ position }) => position.x));
  const minY = Math.min(...positioned.map(({ position }) => position.y));
  const maxX = Math.max(...positioned.map(({ position }) => position.x + position.width));
  const maxY = Math.max(...positioned.map(({ position }) => position.y + position.height));
  const svg = document.createElementNS(svgNs, "svg");
  svg.setAttribute("class", "section-plan");
  svg.setAttribute("viewBox", `${minX} ${minY} ${maxX - minX} ${maxY - minY}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Plot layout for section ${section}`);

  for (const { plot, position } of positioned) {
    const tile = document.createElementNS(svgNs, "g");
    tile.setAttribute("class", `plot-box ${colors[detailCategory(plot)]}`);
    const rect = document.createElementNS(svgNs, "rect");
    rect.setAttribute("x", position.x);
    rect.setAttribute("y", position.y);
    rect.setAttribute("width", position.width);
    rect.setAttribute("height", position.height);
    rect.setAttribute("rx", ".35");
    const label = document.createElementNS(svgNs, "text");
    label.setAttribute("x", String(position.x + position.width / 2));
    label.setAttribute("y", String(position.y + position.height / 2 + .6));
    label.textContent = plot.subSection;
    const title = document.createElementNS(svgNs, "title");
    const name = mapPlotName(plot);
    title.textContent = `${plotNumber(plot)}${name ? ` · ${name}` : ""} · ${detailCategoryLabel(plot)}`;
    tile.append(rect, label, title);
    svg.append(tile);
  }
  return svg;
}

function createDetailLegend() {
  const legend = makeElement("div", undefined, "detail-legend");
  const items = [
    ["occupied", "Fully occupied"],
    ["veteran", "Veteran"],
    ["reserved", "Reserved"],
    ["goldStar", "Gold Star Mother"],
    ["vacant", "Vacant"],
    ["closed", "Closed"],
    ["partial", "Partially occupied"],
  ];
  for (const [category, label] of items) {
    const item = makeElement("span");
    item.append(makeElement("i", undefined, `detail-swatch ${colors[category]}`));
    item.append(document.createTextNode(label));
    legend.append(item);
  }
  return legend;
}

function renderSectionDetails(section, group, data) {
  const card = byId("section-details");
  card.replaceChildren();
  card.append(makeElement("h3", `Section ${section}`));
  card.append(makeElement("p", sectionSummary(group), "muted"));
  card.append(createPlotLayout(section, group, data));
  card.append(createDetailLegend());

  for (const plot of group) {
    const detail = makeElement("div", undefined, "plot-detail");
    const info = makeElement("div", undefined, "plot-detail-info");
    const name = mapPlotName(plot);
    const heading = makeElement("h4", `${plotNumber(plot)}${name ? ` · ${name}` : ""}`);
    info.append(heading);
    info.append(makeElement("p", detailCategoryLabel(plot)));
    const dates = [plot.birthDate && `Born: ${plot.birthDate}`, plot.deathDate && `Died: ${plot.deathDate}`]
      .filter(Boolean).join(" · ");
    if (dates) info.append(makeElement("p", dates));
    detail.append(info);
    const photos = markerLinks(plot.tombstone).filter((photo) => normalize(photo) !== "n/a");
    if (photos.length && !isReserved(plot)) {
      const gallery = makeElement("div", undefined, "plot-photos");
      for (const [index, photo] of photos.entries()) {
        const link = makeLink(photo, "View marker");
        if (link.tagName === "A") {
          link.className = "plot-photo";
          const image = document.createElement("img");
          image.src = link.href;
          image.alt = `Marker${photos.length > 1 ? ` photo ${index + 1}` : ""} for ${name || `plot ${plotNumber(plot)}`}`;
          image.loading = "lazy";
          image.addEventListener("error", () => {
            link.textContent = "Marker photo unavailable";
          });
          link.replaceChildren(image);
          gallery.append(link);
        } else {
          gallery.append(makeElement("span", "Marker photo unavailable", "plot-photo-error"));
        }
      }
      detail.append(gallery);
    }
    card.append(detail);
  }
}

function createSectionMap(data) {
  const svg = byId("cemetery-map");
  const mapHeight = Math.max(
    data.map.height,
    ...Object.values(data.sectionBounds).map((bounds) => bounds.y + bounds.height),
  );
  svg.setAttribute("viewBox", `0 0 ${data.map.width} ${mapHeight}`);
  const ground = document.createElementNS(svgNs, "rect");
  ground.setAttribute("class", "map-ground");
  ground.setAttribute("x", "0");
  ground.setAttribute("y", "0");
  ground.setAttribute("width", String(data.map.width));
  ground.setAttribute("height", String(mapHeight));
  ground.setAttribute("rx", "1");
  svg.append(ground);

  for (const alley of data.alleyways) {
    const path = document.createElementNS(svgNs, "rect");
    path.setAttribute("class", "map-path");
    path.setAttribute("x", alley.x);
    path.setAttribute("y", alley.y);
    path.setAttribute("width", alley.vertical ? alley.width : alley.width);
    path.setAttribute("height", alley.vertical ? mapHeight : alley.height);
    svg.append(path);
    if (alley.vertical) {
      const label = document.createElementNS(svgNs, "text");
      label.setAttribute("class", "map-path-label");
      label.setAttribute("x", String(alley.x + alley.width / 2));
      label.setAttribute("y", String(mapHeight / 2));
      label.setAttribute("transform", `rotate(-90 ${alley.x + alley.width / 2} ${mapHeight / 2})`);
      label.setAttribute("text-anchor", "middle");
      label.textContent = alley.label.toUpperCase();
      svg.append(label);
    }
  }

  for (const [section, position] of Object.entries(data.sectionPositions)) {
    const group = sectionGroups.get(section) || [];
    const bounds = data.sectionBounds[section];
    const tile = document.createElementNS(svgNs, "g");
    tile.setAttribute("class", `section-tile ${sectionStatus(group)}`);
    tile.setAttribute("data-section", section);
    tile.setAttribute("tabindex", "0");
    tile.setAttribute("role", "button");
    tile.setAttribute("aria-label", `Section ${section}: ${sectionStatusLabel(group)}`);
    const rect = document.createElementNS(svgNs, "rect");
    rect.setAttribute("x", bounds.x);
    rect.setAttribute("y", bounds.y);
    rect.setAttribute("width", bounds.width);
    rect.setAttribute("height", bounds.height);
    rect.setAttribute("rx", ".5");
    const label = document.createElementNS(svgNs, "text");
    label.setAttribute("x", String(bounds.x + bounds.width / 2));
    label.setAttribute("y", String(bounds.y + bounds.height / 2 + 1));
    label.textContent = section;
    tile.append(rect, label);
    const title = document.createElementNS(svgNs, "title");
    title.textContent = `Section ${section} — ${sectionStatusLabel(group)}. Select to see plot layout.`;
    tile.append(title);

    const activate = () => {
      if (selectedSection) {
        const previous = svg.querySelector(`[data-section="${CSS.escape(selectedSection)}"]`);
        previous?.classList.remove("is-selected");
      }
      selectedSection = section;
      tile.classList.add("is-selected");
      renderSectionDetails(section, group, data);
    };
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
    for (const tile of svg.querySelectorAll(".section-tile")) {
      const group = sectionGroups.get(tile.dataset.section) || [];
      const matches = !query || tile.dataset.section.includes(query)
        || group.some((plot) =>
          `${plotNumber(plot)} ${mapPlotName(plot)}`.toLowerCase().includes(query),
        );
      tile.style.opacity = matches ? "1" : ".18";
    }
  });
}

function sectionStatusLabel(group) {
  const category = sectionStatus(group).replace("status-", "");
  return mapCategoryLabel(category);
}

function appendTableCell(row, text, className) {
  const cell = document.createElement("td");
  if (className) cell.className = className;
  cell.textContent = text || "";
  row.append(cell);
  return cell;
}

function visiblePlots() {
  return peoplePlots.filter((plot) => {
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
  const visible = visiblePlots().sort((a, b) =>
    compareDirectoryNames(a, b)
    || a.section.localeCompare(b.section, undefined, { numeric: true })
    || a.subSection.localeCompare(b.subSection, undefined, { numeric: true }),
  );
  rows.replaceChildren();
  for (const plot of visible) {
    const row = document.createElement("tr");
    appendTableCell(row, displayDirectoryName(plot), "name-cell");
    appendTableCell(row, plotNumber(plot));
    const status = appendTableCell(row, statusText(plot));
    addBadge(status, affiliation(plot));
    appendTableCell(row, plot.birthDate);
    appendTableCell(row, plot.deathDate);
    appendTableCell(row, affiliation(plot) ? plot.notes : "", "affiliation-cell");
    const obituaryCell = appendTableCell(row, "", "link-cell");
    const obituary = makeLink(plot.obituary, "View obituary");
    if (obituary) obituaryCell.append(obituary);
    const markerCell = appendTableCell(row, "", "link-cell");
    const markers = markerLinks(plot.tombstone);
    for (const [index, marker] of markers.entries()) {
      markerCell.append(makeLink(marker, `View marker${markers.length > 1 ? ` ${index + 1}` : ""}`));
    }
    byId("directory-rows").append(row);
  }
  byId("record-count").textContent = `Showing ${visible.length.toLocaleString()} of ${peoplePlots.length.toLocaleString()} occupied plots, sorted primarily by last name.`;
  byId("no-results").hidden = visible.length > 0;
}

function setupFilters() {
  const statuses = [...new Set(peoplePlots.map((plot) => plot.status).filter(Boolean))]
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
    const response = await fetch("data/plots.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`Unable to load directory data (${response.status}).`);
    const data = await response.json();
    plots = data.plots;
    peoplePlots = plots.filter((plot) => {
      const status = normalize(plot.status);
      return Boolean(plot.name)
        && (status.includes("occupied") || status.includes("military affiliation") || status === "occuped");
    });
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
